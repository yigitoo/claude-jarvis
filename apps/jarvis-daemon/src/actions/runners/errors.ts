/** The action definition itself is not allowed (bad URL, path outside workspaces...). */
export class ActionRejectedError extends Error {
  override name = "ActionRejectedError";
}
