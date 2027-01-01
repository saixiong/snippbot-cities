/** The Python the tests start: `PYTHON` when set, else the name this system knows it by. */
export const PYTHON = process.env.PYTHON ?? (process.platform === "win32" ? "python" : "python3");
