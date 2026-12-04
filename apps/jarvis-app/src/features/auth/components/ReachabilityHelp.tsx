const Cmd = ({ children }: { children: string }) => <code className="font-mono text-[0.9em]">{children}</code>;

/** Plain-language checklist for "can't reach your computer". */
export function ReachabilityHelp() {
  return (
    <>
      Jarvis talks to your computer only over your private Tailscale network. Check that:
      <ul className="mt-2 flex list-disc flex-col gap-1 pl-4">
        <li>Tailscale is on, on this device and on your computer.</li>
        <li>
          Jarvis is running on the computer (<Cmd>jarvis start</Cmd>).
        </li>
        <li>
          You opened the https://…ts.net address that <Cmd>jarvis pair</Cmd> shows, not a raw IP.
        </li>
      </ul>
    </>
  );
}
