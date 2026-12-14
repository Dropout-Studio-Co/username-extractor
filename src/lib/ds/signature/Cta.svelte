<script lang="ts">
	import type { Snippet } from "svelte";
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from "svelte/elements";
	import { cn } from "../utils";

	type Props = HTMLButtonAttributes &
		HTMLAnchorAttributes & {
			variant?: "primary" | "secondary" | "compact";
			size?: "md" | "sm";
			href?: string | undefined;
			loading?: boolean;
			arrow?: boolean;
			dot?: boolean;
			class?: string;
			children: Snippet;
			ref?: HTMLElement | null;
		};

	let {
		variant = "primary",
		size = "md",
		href,
		loading = false,
		disabled = false,
		onclick,
		tabindex,
		arrow = true,
		dot = false,
		type = "button",
		class: className = "",
		ref = $bindable(null),
		children,
		...rest
	}: Props = $props();

	const inactive = $derived(Boolean(disabled || loading));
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
			"group relative inline-flex touch-manipulation items-center justify-center gap-2 overflow-hidden rounded-full text-center wrap-anywhere text-button leading-5 font-semibold uppercase no-underline hover:no-underline focus:no-underline active:no-underline visited:no-underline focus-visible:bg-focus-surface! focus-visible:text-focus-foreground! disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-disabled-background disabled:text-disabled-foreground disabled:opacity-100 aria-disabled:pointer-events-none aria-disabled:cursor-not-allowed aria-disabled:bg-disabled-background aria-disabled:text-disabled-foreground aria-disabled:opacity-100 motion-safe:transition-[background-color,color,opacity] motion-safe:duration-editorial motion-safe:ease-standard motion-reduce:transition-none [&_[data-icon]]:size-4 [&_[data-icon]]:shrink-0",
			(variant === "primary" || variant === "compact") &&
				"primary-fill-wipe bg-signal text-background hover:text-primary-hover-foreground focus-visible:bg-focus-button-surface! focus-visible:text-focus-button-foreground! motion-safe:ease-interaction",
			variant === "secondary" && "surface-control text-foreground hover:surface-control-hover",
			variant === "compact"
				? "min-h-10 px-3 py-1 pointer-coarse:min-h-11"
				: size === "sm"
					? "min-h-10 px-4 py-1 pointer-coarse:min-h-11"
					: "min-h-11 px-7 py-2",
			className
		)
	);
	const arrowHeadClass =
		"ds-icon-arrow-up-right-head motion-safe:duration-fast motion-safe:ease-standard origin-center [transform-box:fill-box] motion-safe:transition-transform motion-safe:group-hover:[transform:translate(2px,-2px)] motion-safe:group-focus-visible:[transform:translate(2px,-2px)] motion-safe:group-active:[transform:translate(2px,-2px)] motion-reduce:transition-none";
</script>

{#snippet content()}
	{#if loading}
		<svg
			xmlns="http://www.w3.org/2000/svg"
			data-cta-spinner
			aria-hidden="true"
			focusable="false"
			width="24"
			height="24"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
			class="relative z-[2] size-4 shrink-0 motion-safe:animate-spin motion-reduce:animate-none"
		>
			<path d="M21 12a9 9 0 1 1-6.219-8.56" />
		</svg>
	{/if}
	{#if dot}
		<span
			data-cta-dot
			aria-hidden="true"
			class="relative z-[2] size-2 shrink-0 rounded-full bg-current motion-safe:animate-[ctaPulse_var(--motion-cta-pulse)_var(--motion-ease)_infinite]"
		></span>
	{/if}
	<span class="relative z-[2]">{@render children()}</span>
	{#if arrow}
		<span aria-hidden="true" class="relative z-[2] inline-flex items-center">
			<svg
				xmlns="http://www.w3.org/2000/svg"
				width="24"
				height="24"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2.25"
				stroke-linecap="round"
				stroke-linejoin="round"
				focusable="false"
				aria-hidden="true"
				data-icon="inline-end"
				class="ds-icon-arrow-up-right shrink-0"
			>
				<path d="M7 7h10v10" class={arrowHeadClass} />
				<path d="M17 7 12 12" class={arrowHeadClass} />
				<path d="m7 17 5-5" />
			</svg>
		</span>
	{/if}
{/snippet}

{#if href !== undefined}
	<a
		bind:this={ref}
		data-slot="button"
		href={inactive ? undefined : href}
		tabindex={inactive ? -1 : tabindex}
		aria-disabled={inactive || undefined}
		aria-busy={loading || undefined}
		onclick={handleAnchorClick}
		class={classes}
		{...rest}
	>
		{@render content()}
	</a>
{:else}
	<button
		bind:this={ref}
		data-slot="button"
		{type}
		disabled={inactive}
		tabindex={inactive ? -1 : tabindex}
		aria-busy={loading || undefined}
		{onclick}
		class={classes}
		{...rest}
	>
		{@render content()}
	</button>
{/if}
