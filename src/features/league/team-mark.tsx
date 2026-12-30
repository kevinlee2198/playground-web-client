const HEX_CODE_OR_NAME = /^(#[0-9a-f]{3,8}|[a-z]+)$/i;

export function TeamMark({ color }: { color: string | null }) {
  const style =
    color && HEX_CODE_OR_NAME.test(color) ? { backgroundColor: color } : undefined;

  return (
    <span
      aria-hidden="true"
      className="size-5 shrink-0 rounded-full border bg-muted"
      style={style}
    />
  );
}
