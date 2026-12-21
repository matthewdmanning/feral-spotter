import { useState } from 'react'

interface Poster {
  ready: boolean
  addComment: (text: string) => Promise<boolean>
}

/** The comment box's text and its post flow: cleared only once posted. */
export function usePinCommentComposer(pin: Poster) {
  const [text, setText] = useState('')
  return {
    text,
    setText,
    canPost: pin.ready && !!text.trim(),
    post: async () => {
      if (await pin.addComment(text)) setText('')
    },
  }
}
