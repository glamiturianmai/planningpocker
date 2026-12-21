const PING_INTERVAL_MS = 30_000
const MIN_RETRY_DELAY_MS = 1_000
const MAX_RETRY_DELAY_MS = 15_000
const ROOM_NOT_FOUND_CODE = 1008

type ConnectionHandlers = {
  onLost: () => void
  onRoomNotFound: () => void
}

export function keepRoomConnected(
  connect: () => WebSocket,
  { onLost, onRoomNotFound }: ConnectionHandlers,
) {
  let stopped = false
  let retryDelay = MIN_RETRY_DELAY_MS
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let closeCurrent = () => {}

  function open() {
    const socket = connect()
    let awaitingReply = false
    let finished = false
    let pingTimer: ReturnType<typeof setInterval> | undefined

    function finish() {
      finished = true
      clearInterval(pingTimer)
      socket.close()
    }
    function handleLoss(code?: number) {
      if (finished) return
      finish()
      if (code === ROOM_NOT_FOUND_CODE) {
        onRoomNotFound()
        return
      }
      onLost()
      retryTimer = setTimeout(open, retryDelay)
      retryDelay = Math.min(retryDelay * 2, MAX_RETRY_DELAY_MS)
    }
    function ping() {
      if (awaitingReply) {
        handleLoss()
        return
      }
      awaitingReply = true
      socket.send(JSON.stringify({ ping: true }))
    }

    closeCurrent = finish
    socket.addEventListener('open', () => {
      if (!finished) pingTimer = setInterval(ping, PING_INTERVAL_MS)
    })
    socket.addEventListener('message', () => {
      awaitingReply = false
      retryDelay = MIN_RETRY_DELAY_MS
    })
    socket.addEventListener('close', (event) => handleLoss(event.code))
  }

  function stop() {
    if (stopped) return
    stopped = true
    clearTimeout(retryTimer)
    closeCurrent()
  }

  open()
  return stop
}
