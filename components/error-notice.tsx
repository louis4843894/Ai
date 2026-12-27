/** Buttons can sit far below the notices on phones, so a new error scrolls itself into view. */
function showInView(node: HTMLElement | null) {
  node?.scrollIntoView({ block: "center" });
}

export function ErrorNotice({ message }: { message: string }) {
  return <p key={message} ref={showInView} role="alert" className="notice-error mb-4">{message}</p>;
}
