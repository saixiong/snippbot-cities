/** A client's refusal or failure. `message` is shown as it is, so it must be a plain sentence. */
export class TownError extends Error {
  constructor(
    message: string,
    readonly code: string = "error",
  ) {
    super(message);
    this.name = "TownError";
  }
}
