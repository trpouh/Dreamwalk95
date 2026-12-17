/** Tiny DOM helper: h('div.cls', {attr}, ...children). */
export function h<T extends HTMLElement = HTMLElement>(
  tag: string,
  attrs: Record<string, string | ((e: Event) => void)> = {},
  ...children: (Node | string)[]
): T {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name) as T;
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === 'function') el.addEventListener(k, v);
    else el.setAttribute(k, v);
  }
  el.append(...children);
  return el;
}

/** A bevelled window with a gradient title bar. */
export function win(title: string, body: Node[], cls = ''): HTMLDivElement {
  return h<HTMLDivElement>('div.win', { class: `win ${cls}`.trim(), role: 'dialog', 'aria-label': title },
    h('div.titlebar', {}, h('span', {}, title), h('span.x', { 'aria-hidden': 'true' }, '×')),
    h('div.body', {}, ...body),
  );
}
