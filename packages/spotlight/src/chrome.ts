const made = new WeakSet<Node>()

export const chrome = <E extends Element>(el: E): E => {
  made.add(el)
  return el
}

export const isChrome = (node: Node): boolean => {
  for (let at: Node | null = node; at; at = at.parentNode) if (made.has(at)) return true
  return false
}
