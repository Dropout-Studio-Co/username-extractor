import { clsx, type ClassValue } from "clsx";
import {
	extendTailwindMerge,
	validators,
	type ConfigExtension,
	type DefaultClassGroupIds,
	type DefaultThemeGroupIds
} from "tailwind-merge";

type ConcentricClassGroup =
	"concentric-p" | "concentric-inset" | "concentric-body" | "concentric-inner" | "concentric-outer";

export const twMergeConfig: ConfigExtension<
	ConcentricClassGroup | DefaultClassGroupIds,
	DefaultThemeGroupIds
> = {
	extend: {
		theme: {
			radius: [
				"small",
				"control",
				"surface",
				"overlay",
				"choice",
				"concentric",
				"concentric-inner"
			],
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
			duration: [{ duration: ["fast", "base", "hover", "slow", "editorial"] }],
			"concentric-p": [{ "concentric-p": [validators.isNumber] }],
			"concentric-inset": [{ "concentric-inset": [validators.isNumber] }],
			"concentric-body": ["concentric-body"],
			"concentric-inner": [
				{
					"concentric-inner": [
						"xs",
						"sm",
						"md",
						"lg",
						"xl",
						"2xl",
						"3xl",
						"4xl",
						"choice",
						"small",
						"control",
						"surface",
						"overlay",
						"full"
					]
				}
			],
			"concentric-outer": [
				{
					"concentric-outer": [
						"xs",
						"sm",
						"md",
						"lg",
						"xl",
						"2xl",
						"3xl",
						"4xl",
						"choice",
						"small",
						"control",
						"surface",
						"overlay",
						"full"
					]
				}
			]
		},
		conflictingClassGroups: {
			"concentric-p": [
				"concentric-inset",
				"concentric-body",
				"p",
				"px",
				"py",
				"ps",
				"pe",
				"pbs",
				"pbe",
				"pt",
				"pr",
				"pb",
				"pl"
			],
			"concentric-inset": ["concentric-p"],
			"concentric-body": [
				"concentric-p",
				"p",
				"px",
				"py",
				"ps",
				"pe",
				"pbs",
				"pbe",
				"pt",
				"pr",
				"pb",
				"pl"
			],
			p: ["concentric-p", "concentric-body"]
		}
	}
};

export const twMerge = extendTailwindMerge<ConcentricClassGroup>(twMergeConfig);

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const revealFocusedElement = (event: FocusEvent) => {
	const target = event.target;
	if (target instanceof HTMLElement) target.scrollIntoView({ block: "nearest", inline: "nearest" });
};

export type WithoutChild<T> = T extends { child?: unknown } ? Omit<T, "child"> : T;
export type WithoutChildren<T> = T extends { children?: unknown } ? Omit<T, "children"> : T;
export type WithoutChildrenOrChild<T> = WithoutChildren<WithoutChild<T>>;
export type WithElementRef<T, U extends HTMLElement = HTMLElement> = T & { ref?: U | null };
