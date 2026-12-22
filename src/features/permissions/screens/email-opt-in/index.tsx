import { ConsentChoiceScreen } from '@/src/features/permissions/components/ConsentChoiceScreen'
import { continueConsentChain } from '@/src/shared/consent/consentFlow'
import { saveEmailOptIn } from '@/src/features/permissions/hooks/saveEmailOptIn'
import { useAuthStore } from '@/src/features/auth/lib/authStore'
import consentCopy from '@/src/features/permissions/copy/consentDisclosure.json'
import { emailOptInCopy, formatCopy } from '@/src/shared/config/text'
import { maskEmail } from '@/src/shared/utils/maskEmail'

/**
 * Asks, before the analytics screen, whether the user wants email updates.
 * Unlike analytics, the box starts unchecked: email is opt-in, so pressing
 * Continue without a choice means "no".
 */
export default function EmailOptInScreen() {
  const email = useAuthStore((s) => s.user?.email)

  return (
    <ConsentChoiceScreen
      copy={consentCopy.emailOptIn}
      defaultChecked={false}
      footnote={
        email
          ? formatCopy(emailOptInCopy.footnote, { email: maskEmail(email) })
          : undefined
      }
      onContinue={(checked) => {
        void saveEmailOptIn(checked)
        continueConsentChain('/email-opt-in')
      }}
    />
  )
}
