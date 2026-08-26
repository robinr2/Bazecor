import Store from "@Renderer/utils/Store";

/**
 * True when the connected keyboard runs the newer superkey firmware.
 *
 * The flag is written by the capability check in App.tsx after a connect. The
 * value is stored loosely, so accept the shapes that appear in practice.
 */
export const isSk20 = () => {
  const raw = Store.getStore().get("capabilities.sk20");
  return raw === true || raw === "true" || raw === 1 || raw === "1";
};

export default isSk20;
