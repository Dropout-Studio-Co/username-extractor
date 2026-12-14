<script lang="ts">
	import type { Snippet } from "svelte";
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from "svelte/elements";
	import { cn } from "../utils";

	type AccessibleName =
		{ "aria-label": string; "aria-labelledby"?: string } | { "aria-label"?: string; "aria-labelledby": string };

	type Props = Omit<HTMLButtonAttributes & HTMLAnchorAttributes, "aria-label" | "aria-labelledby"> &
		AccessibleName & {
			tone?: "default" | "destructive";
			href?: string | undefined;
			class?: string;
			children: Snippet;
			ref?: HTMLElement | null;
		};

	let {
		tone = "default",
		href,
		disabled = false,
		onclick,
		tabindex,
		type = "button",
		class: className = "",
		ref = $bindable(null),
		children,
		...rest
	}: Props = $props();

	const inactive = $derived(Boolean(disabled));
	const handleAnchorClick: HTMLAnchorAttributes["onclick"] = event => {
		if (inactive) {
			event.preventDefault();
			event.stopPropagation();
			return;
		}
		onclick?.(event);
	};
	const classes = $derived(
		cn(
			"sleek group surface-control relative inline-flex size-10 shrink-0 touch-manipulation cursor-pointer items-center justify-center rounded-full p-0 text-foreground backdrop-blur-sm no-underline hover:no-underline focus:no-underline active:no-underline visited:no-underline focus-visible:bg-focus-surface! focus-visible:text-focus-foreground! disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-disabled-background disabled:text-disabled-foreground disabled:opacity-100 aria-disabled:pointer-events-none aria-disabled:cursor-not-allowed aria-disabled:bg-disabled-background aria-disabled:text-disabled-foreground aria-disabled:opacity-100 motion-safe:transition-colors motion-safe:duration-fast motion-safe:ease-standard motion-reduce:transition-none after:absolute after:content-[''] pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:after:size-11 [&_[data-icon]]:size-4 [&_[data-icon]]:shrink-0",
			tone === "default" && "hover:surface-control-hover",
			tone === "destructive" && "pointer-fine:hover:bg-destructive/10 pointer-fine:hover:text-destructive",
			className
		)
	);
</script>

{#if href !== undefined}
	<a
		bind:this={ref}
		data-slot="button"
		href={inactive ? undefined : href}
		tabindex={inactive ? -1 : tabindex}
		aria-disabled={inactive || undefined}
		onclick={handleAnchorClick}
		class={classes}
		{...rest}
	>
		{@render children()}
	</a>
{:else}
	<button
		bind:this={ref}
		data-slot="button"
		{type}
		disabled={inactive}
		tabindex={inactive ? -1 : tabindex}
		{onclick}
		class={classes}
		{...rest}
	>
		{@render children()}
	</button>
{/if}
