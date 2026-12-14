<!--
    Signed-in account cluster, rendered inline inside the invisible header in +layout.svelte. Ported verbatim from the
    sibling tools (day-zero / invoice-generator / order-processor) so the sign-in/out chrome is identical
    across all four: the avatar (hover-expands a name/email pill on fine pointers) sits beside Settings +
    Sign out shadcn Tooltip icon buttons, shown identically at every width — no mobile dialog.
    Sign out is a plain <a href="/api/logout"> link (data-sveltekit-reload) — a native server logout
    that needs ZERO client JS, so a layout-subtree hydration failure can't leave it dead (see below).
-->
<script lang="ts">
    import { cn } from "$lib/utils";
    import * as Tooltip from "$lib/components/ui/tooltip";
    import { IconButton } from "$lib/ds/signature";
    import { Power, Settings, User } from "@lucide/svelte";

    interface Props {
        user: {
            email: string;
            name: string;
            image?: string | null | undefined;
        };
        currentUser: { name: string };
    }

    let { user, currentUser }: Props = $props();

    let expanded = $state(false);
</script>

{#snippet avatarVisual(sizeClass: string, iconClass: string)}
    <div
        class={cn(
            "sleek relative flex shrink-0 items-center justify-center rounded-full text-sm font-semibold",
            "border-hair bg-card text-foreground border backdrop-blur-sm",
            sizeClass,
            user.image && "overflow-hidden p-0"
        )}
    >
        {#if user.image}
            <img src={user.image} alt={user.name} class="h-full w-full object-cover" referrerpolicy="no-referrer" />
        {:else}
            <User class={iconClass} aria-hidden="true" />
        {/if}
    </div>
{/snippet}

<div class="relative">
    <div class="flex items-center gap-2">
        <div
            class="group relative flex items-center"
            role="group"
            aria-label="User profile"
            onmouseenter={() => (expanded = true)}
            onmouseleave={() => (expanded = false)}
        >
            <div class="relative z-10">
                {@render avatarVisual("h-10 w-10", "h-5 w-5")}
            </div>

            <div
                class={cn(
                    "border-hair bg-card sleek absolute right-0 flex h-10 items-center overflow-hidden rounded-full border whitespace-nowrap backdrop-blur-sm",
                    expanded ? "w-auto pr-12 pl-3 opacity-100" : "w-0 pr-0 pl-0 opacity-0"
                )}
            >
                <div class="flex flex-col justify-center">
                    <span class="text-foreground text-sm leading-tight font-medium whitespace-nowrap">
                        {currentUser.name}
                    </span>
                    <span class="text-ink-muted text-xs leading-tight whitespace-nowrap">{user.email}</span>
                </div>
            </div>
        </div>

        <Tooltip.Provider delayDuration={150}>
            <Tooltip.Root>
                <Tooltip.Trigger>
                    {#snippet child({ props })}
                        <IconButton href="/settings" aria-label="Settings" {...props}>
                            <Settings
                                class="text-ink-muted pointer-fine:group-hover:text-foreground size-[1.125rem] transition-colors"
                                aria-hidden="true"
                            />
                        </IconButton>
                    {/snippet}
                </Tooltip.Trigger>
                <Tooltip.Content side="bottom">Settings</Tooltip.Content>
            </Tooltip.Root>
        </Tooltip.Provider>

        <Tooltip.Provider delayDuration={150}>
            <Tooltip.Root>
                <Tooltip.Trigger>
                    {#snippet child({ props })}
                        <!-- Native link (exactly like Settings above), NOT a JS button: a full navigation
                             to /api/logout works even if this layout subtree never hydrates. data-sveltekit-reload
                             forces a real browser navigation (no client router) so it reaches the server endpoint. -->
                        <IconButton
                            href="/api/logout"
                            data-sveltekit-reload
                            tone="destructive"
                            aria-label="Sign out"
                            {...props}
                        >
                            <Power
                                class="text-ink-muted pointer-fine:group-hover:text-destructive size-[1.125rem] transition-colors"
                                aria-hidden="true"
                            />
                        </IconButton>
                    {/snippet}
                </Tooltip.Trigger>
                <Tooltip.Content side="bottom">Sign out</Tooltip.Content>
            </Tooltip.Root>
        </Tooltip.Provider>
    </div>
</div>
