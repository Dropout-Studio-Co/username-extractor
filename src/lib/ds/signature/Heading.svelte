<script lang="ts">
	import type { Snippet } from "svelte";
	import { cn } from "../utils";

	type Size = "display" | "title-lg" | "title" | "title-sm" | "subtitle" | "lead";

	let {
		children,
		as = "h2",
		size = "title",
		weight = 540,
		opsz = 120,
		numeral = false,
		class: className = ""
	}: {
		children: Snippet;
		as?: string;
		size?: Size;
		weight?: number;
		opsz?: number;
		numeral?: boolean;
		class?: string;
	} = $props();

	const sizeClass: Record<Size, string> = {
		display: "text-display",
		"title-lg": "text-title-lg",
		title: "text-title",
		"title-sm": "text-title-sm",
		subtitle: "text-subtitle",
		lead: "text-lead"
	};

	const safeWeight = $derived(Math.min(weight, numeral ? 700 : 600));
	const style = $derived(
		`font-weight: ${safeWeight}; font-variation-settings: 'opsz' ${opsz}, 'wght' ${safeWeight};`
	);
</script>

<svelte:element
	this={as}
	class={cn(sizeClass[size], "leading-heading text-foreground min-w-0 text-balance wrap-anywhere", className)}
	{style}
>
	{@render children()}
</svelte:element>
