<script lang="ts">
	import type { Snippet } from "svelte";
	import { cn } from "../utils";

	let {
		children,
		as = "span",
		class: className = ""
	}: {
		children: Snippet;
		as?: string;
		class?: string;
	} = $props();
</script>

<svelte:element this={as} class={cn("text-micro text-muted-foreground tracking-[0.28em] uppercase", className)}>
	{@render children()}
</svelte:element>
