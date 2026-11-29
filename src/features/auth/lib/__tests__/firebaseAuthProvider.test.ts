import { GoogleSignin } from '@react-native-google-signin/google-signin'
import { mockGoogleSignInResponse } from '@react-native-google-signin/google-signin/jest/build/jest/setup'
import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  verifyBeforeUpdateEmail,
  sendPasswordResetEmail,
  signOut as firebaseSignOut,
} from '@react-native-firebase/auth'
import { createFirebaseAuthProvider } from '@/src/features/auth/lib/firebaseAuthProvider'

const firebaseUser = { uid: 'user-4', email: 'cat@example.com' }

describe('Firebase auth provider', () => {
  it('maps email sign-in results to the public user shape', async () => {
    jest
      .mocked(signInWithEmailAndPassword)
      .mockResolvedValueOnce({ user: firebaseUser } as never)

    await expect(
      createFirebaseAuthProvider().signInWithEmail('cat@example.com', 'secret'),
    ).resolves.toEqual({ uid: 'user-4', email: 'cat@example.com' })
    expect(signInWithEmailAndPassword).toHaveBeenCalledWith(
      getAuth(),
      'cat@example.com',
      'secret',
    )
  })

  it('names a registered account and re-reports it, since sign-in fired before the name existed', async () => {
    jest
      .mocked(createUserWithEmailAndPassword)
      .mockResolvedValueOnce({ user: firebaseUser } as never)
    const provider = createFirebaseAuthProvider()
    const reported = jest.fn()
    provider.onAuthStateChanged(reported)

    await expect(
      provider.registerWithEmail('cat@example.com', 'secret', 'Cat Friend'),
    ).resolves.toEqual({
      uid: 'user-4',
      email: 'cat@example.com',
      displayName: 'Cat Friend',
    })
    expect(updateProfile).toHaveBeenCalledWith(firebaseUser, {
      displayName: 'Cat Friend',
    })
    expect(reported).toHaveBeenLastCalledWith(
      expect.objectContaining({ uid: 'user-4', displayName: 'Cat Friend' }),
    )
  })

  it('exchanges both Google tokens for a Firebase session in a released build', async () => {
    const credential = { providerId: 'google.com', token: 'credential' }
    jest
      .mocked(GoogleAuthProvider.credential)
      .mockReturnValueOnce(credential as never)
    jest
      .mocked(signInWithCredential)
      .mockResolvedValueOnce({ user: firebaseUser } as never)

    await expect(
      createFirebaseAuthProvider().signInWithProvider('google'),
    ).resolves.toEqual(firebaseUser)

    expect(GoogleAuthProvider.credential).toHaveBeenCalledWith(
      mockGoogleSignInResponse.data.idToken,
      'mockAccessToken',
    )
    expect(signInWithCredential).toHaveBeenCalledWith(getAuth(), credential)
  })

  it('still clears the Firebase session when federated SDK sign-out fails', async () => {
    jest
      .spyOn(GoogleSignin, 'signOut')
      .mockRejectedValueOnce(new Error('native logout failed'))
    jest.mocked(firebaseSignOut).mockResolvedValueOnce(undefined)

    await expect(
      createFirebaseAuthProvider().signOut(),
    ).resolves.toBeUndefined()

    expect(firebaseSignOut).toHaveBeenCalledTimes(1)
    expect(firebaseSignOut).toHaveBeenCalledWith(getAuth())
  })

  it('changeEmail asks Firebase to verify the new address first', async () => {
    jest.mocked(getAuth).mockReturnValueOnce({
      currentUser: firebaseUser,
    } as never)

    await createFirebaseAuthProvider().changeEmail('new@example.com')

    expect(verifyBeforeUpdateEmail).toHaveBeenCalledWith(
      firebaseUser,
      'new@example.com',
    )
  })

  it('changeEmail rejects when signed out', async () => {
    await expect(
      createFirebaseAuthProvider().changeEmail('new@example.com'),
    ).rejects.toThrow('NOT_SIGNED_IN')
  })

  describe('sendPasswordReset', () => {
    const signedIn = (user: object) =>
      jest.mocked(getAuth).mockReturnValueOnce({ currentUser: user } as never)
    const passwordUser = {
      ...firebaseUser,
      providerData: [{ providerId: 'password' }],
    }

    it('sends the reset email to the signed-in account address', async () => {
      signedIn(passwordUser)

      await createFirebaseAuthProvider().sendPasswordReset()

      expect(sendPasswordResetEmail).toHaveBeenCalledWith(
        expect.anything(),
        'cat@example.com',
      )
    })

    it('rejects NOT_SIGNED_IN when signed out', async () => {
      await expect(
        createFirebaseAuthProvider().sendPasswordReset(),
      ).rejects.toThrow('NOT_SIGNED_IN')
    })

    it('rejects NOT_PASSWORD_ACCOUNT for a provider account', async () => {
      signedIn({
        ...firebaseUser,
        providerData: [{ providerId: 'google.com' }],
      })

      await expect(
        createFirebaseAuthProvider().sendPasswordReset(),
      ).rejects.toThrow('NOT_PASSWORD_ACCOUNT')
      expect(sendPasswordResetEmail).not.toHaveBeenCalled()
    })

    it('rejects NO_EMAIL when the account has no email', async () => {
      signedIn({ ...passwordUser, email: null })

      await expect(
        createFirebaseAuthProvider().sendPasswordReset(),
      ).rejects.toThrow('NO_EMAIL')
      expect(sendPasswordResetEmail).not.toHaveBeenCalled()
    })
  })

  it('propagates Firebase sign-out failure so callers cannot report success', async () => {
    const failure = new Error('Firebase session could not be cleared')
    jest.mocked(firebaseSignOut).mockRejectedValueOnce(failure)

    await expect(createFirebaseAuthProvider().signOut()).rejects.toBe(failure)
    expect(firebaseSignOut).toHaveBeenCalledWith(getAuth())
  })
})
