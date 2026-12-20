export function isWebSocketOpen(socket) {
  return socket?.readyState === 1;
}

export function isWebSocketActive(socket) {
  return typeof socket?.readyState === "number" && socket.readyState < 2;
}
