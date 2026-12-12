import { describe, expect, it, vi } from "vitest";
import { createLogger } from "./logger";

describe("createLogger", () => {
  it("JSON qator yozadi va minimal darajadan pastini o'tkazib yuboradi", () => {
    const write = vi.fn();
    const logger = createLogger("info", write);
    logger.debug("yashirin");
    logger.info("salom", { a: 1 });
    expect(write).toHaveBeenCalledTimes(1);
    expect(JSON.parse(write.mock.calls[0]![0])).toMatchObject({ level: "info", msg: "salom", a: 1 });
  });
});
