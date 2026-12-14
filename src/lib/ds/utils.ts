import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

export const twMergeConfig = {
	extend: {
		theme: {
			radius: ["small", "control", "surface", "overlay", "choice"],
			leading: ["tight-custom", "heading", "body"],
			ease: ["standard", "interaction", "emphasized", "decelerate"],
			container: ["dialog", "table"],
			animate: ["caret-blink"]
		},
		classGroups: {
			"font-size": [
				{
					text: [
						"micro",
						"caption",
						"label",
						"body",
						"body-lg",
						"button",
						"lead",
						"subtitle",
						"title-sm",
						"title",
						"title-lg",
						"display",
						"hero"
					]
				}
			],
			duration: [{ duration: ["fast", "base", "hover", "slow", "editorial"] }]
		}
	}
};

export const twMerge = extendTailwindMerge(twMergeConfig);

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const revealFocusedElement = (event: FocusEvent) => {
	const target = event.target;
	if (target instanceof HTMLElement) target.scrollIntoView({ block: "nearest", inline: "nearest" });
};

export type WithoutChild<T> = T extends { child?: unknown } ? Omit<T, "child"> : T;
export type WithoutChildren<T> = T extends { children?: unknown } ? Omit<T, "children"> : T;
export type WithoutChildrenOrChild<T> = WithoutChildren<WithoutChild<T>>;
export type WithElementRef<T, U extends HTMLElement = HTMLElement> = T & { ref?: U | null };
