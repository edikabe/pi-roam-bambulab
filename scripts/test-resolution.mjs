import { registerHooks } from "node:module";

registerHooks({
	resolve(id, ctx, next) {
		if (id.startsWith("@testing-library/") || id === "jsdom") return next(id, { ...ctx, parentURL: import.meta.url });
		return next(id, ctx);
	},
});
