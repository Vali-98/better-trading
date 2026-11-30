import { installItemCapture } from '../integrations/poe-trade/capture'
import { installSubmissionCapture } from '../integrations/poe-trade/submissionCapture'

export default defineUnlistedScript(() => {
    const stopSubmissions = installSubmissionCapture()
    const stop = installItemCapture()
    const onMessage = (event: MessageEvent) => {
        if (
            event.source !== window ||
            event.origin !== location.origin ||
            event.data?.type !== 'bt-stop-item-capture'
        )
            return
        stop()
        stopSubmissions()
        window.removeEventListener('message', onMessage)
    }
    window.addEventListener('message', onMessage)
})
