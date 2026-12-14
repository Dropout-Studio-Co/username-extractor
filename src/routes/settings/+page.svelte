<script lang="ts">
    import { untrack, onMount } from "svelte";
    import { superForm } from "sveltekit-superforms";
    import { toast } from "svelte-sonner";
    import { enhance } from "$app/forms";
    import { invalidateAll } from "$app/navigation";
    import { authClient } from "$lib/auth-client";
    import {
        ArrowLeft,
        Sparkles,
        RefreshCw,
        Upload,
        Trash2,
        FileText,
        Check,
        AlertTriangle,
        Cloud,
        Fingerprint
    } from "@lucide/svelte";
    import { Cta, Eyebrow, Heading, StatusBadge } from "$lib/ds/signature";
    import { cn } from "$lib/ds/utils";
    import { Input } from "$lib/components/ui/input";
    import * as Select from "$lib/components/ui/select";
    import SettingsSection from "$lib/components/SettingsSection.svelte";
    import SettingsRow from "$lib/components/SettingsRow.svelte";
    import SettingsActions from "$lib/components/SettingsActions.svelte";
    import { isPlatformAuthenticatorAvailable, detectPlatform, biometricLabel } from "$lib/utils/biometric";
    import Switch from "$lib/components/Switch.svelte";
    import TextInput from "$lib/components/TextInput.svelte";

    const inputBase =
        "field-control field-entry w-full text-base leading-6 placeholder:text-muted-foreground disabled:cursor-not-allowed aria-invalid:bg-destructive/20 aria-invalid:placeholder:text-foreground lg:pointer-fine:text-label lg:pointer-fine:leading-5";
    const bodyBase = "text-body leading-body text-foreground";
    const helperBase = "text-caption leading-relaxed text-muted-foreground text-pretty";
    const metaBase = "text-caption text-muted-foreground tabular-nums";
    const KEEP_STRATEGIES = [
        { value: "best", label: "Best score" },
        { value: "oldest", label: "Oldest" },
        { value: "newest", label: "Newest" }
    ];

    let { data } = $props();

    const maskedToken = $derived(data.maskedToken ?? "");
    const maskedCloudflareToken = $derived(data.maskedCloudflareToken ?? "");
    const cloudflareConnected = $derived(Boolean(maskedCloudflareToken && maskedCloudflareToken !== "(decrypt error)"));
    const DEFAULT_MODEL = "@cf/moonshotai/kimi-k2.6";

    // One superForm per section so each card saves itself (matches the sibling tools). Each
    // posts to its own action, which persists ONLY its columns — saving one can't blank another.
    const onUpdated = ({ form: f }: { form: { message?: string } }) => {
        if (f.message) toast.success(f.message);
    };

    const {
        form: exForm,
        errors: exErrors,
        enhance: exEnhance,
        message: exMessage,
        submitting: exSubmitting
    } = superForm(
        untrack(() => data.extractionForm),
        { resetForm: false, onUpdated }
    );

    // Cloudflare save feedback is inline (no toast) — set in this form's own callbacks.
    let cfSaved = $state(false);
    let cfSaveError = $state("");

    const {
        form: cfForm,
        enhance: cfEnhance,
        submitting: cfSubmitting
    } = superForm(
        untrack(() => data.cloudflareForm),
        {
            resetForm: false,
            onSubmit: () => {
                cfSaved = false;
                cfSaveError = "";
            },
            onUpdated: ({ form: f }) => {
                if (f.message === "Saved") {
                    cfSaved = true;
                    cfSaveError = "";
                } else {
                    cfSaveError =
                        typeof f.message === "string" && f.message
                            ? f.message
                            : "Couldn't save your Cloudflare settings.";
                    cfSaved = false;
                }
            }
        }
    );

    const {
        form: nForm,
        enhance: nEnhance,
        message: nMessage,
        submitting: nSubmitting
    } = superForm(
        untrack(() => data.notionForm),
        { resetForm: false, onUpdated }
    );

    // Picker options from the account's cached vision models. Always surfaces the
    // recommended default first and the currently-selected id, even if the live list omits it.
    const modelOptions = $derived.by(() => {
        const list = data.models ?? [];
        const ids = new Set(list.map((m) => m.id));
        const opts = list.map((m) => ({
            id: m.id,
            label:
                m.id === DEFAULT_MODEL
                    ? `${m.label} · recommended`
                    : `${m.label} · experimental${m.deprecated ? " (deprecated)" : ""}`
        }));
        if (!ids.has(DEFAULT_MODEL)) {
            opts.unshift({ id: DEFAULT_MODEL, label: "moonshotai/kimi-k2.6 · recommended" });
        }
        const cur = $cfForm.cloudflareModel;
        if (cur && cur !== DEFAULT_MODEL && !ids.has(cur)) {
            opts.push({ id: cur, label: `${cur.replace(/^@cf\//, "")} · experimental` });
        }
        return opts;
    });

    // The stock Select renders its own trigger content, so resolve the selected
    // option's label (or the placeholder fallback) from the same option lists.
    const selectedModelLabel = $derived(
        modelOptions.find((opt) => opt.id === $cfForm.cloudflareModel)?.label ?? "Select a model"
    );
    // Closed-trigger typeahead reads the `items` prop (bits-ui can't inspect items
    // that aren't mounted), so mirror the option lists into its { value, label } shape.
    const modelSelectItems = $derived(modelOptions.map((opt) => ({ value: opt.id, label: opt.label })));
    const selectedKeepStrategyLabel = $derived(
        KEEP_STRATEGIES.find((opt) => opt.value === $nForm.dedupKeepStrategy)?.label ?? "Keep strategy"
    );

    // Dry-run toggle for the Notion dedup form. Defaults on; Switch's hidden input
    // submits "true"/"false", matching the server's data.get("dryRun") === "true".
    let dryRun = $state(true);

    let refreshingModels = $state(false);
    async function refreshModels() {
        refreshingModels = true;
        try {
            await fetch("/api/cf/models?refresh=1");
            await invalidateAll();
        } finally {
            refreshingModels = false;
        }
    }

    let legacyMarkdown = $state("");
    let legacyNotionToken = $state("");
    let legacyNotionDatabaseId = $state("");
    let legacyMarkdownSubmitting = $state(false);
    let legacyNotionSubmitting = $state(false);

    // ── Platform biometric (WebAuthn: Face ID / Touch ID / Windows Hello / fingerprint) ──
    // The device-accurate label, resolved from the server platform hint so the first
    // render already shows the right name (no flash); UVPAA confirms real availability.
    const biometricName = $derived(biometricLabel(detectPlatform(data.platformHint)));

    type PasskeyRow = { id: string; name?: string | null; createdAt?: string | Date | null };
    let passkeys = $state<PasskeyRow[]>([]);
    let passkeysLoading = $state(true);
    let passkeyBusy = $state(false);
    let passkeyError = $state("");
    let bioSupported = $state(false);

    function formatDate(d: string | Date) {
        const date = typeof d === "string" ? new Date(d) : d;
        return Number.isNaN(date.getTime())
            ? ""
            : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
    }

    async function loadPasskeys() {
        passkeysLoading = true;
        try {
            const res = await authClient.passkey.listUserPasskeys();
            passkeys = (res?.data ?? []) as PasskeyRow[];
        } catch {
            passkeys = [];
        } finally {
            passkeysLoading = false;
        }
    }

    onMount(async () => {
        bioSupported = await isPlatformAuthenticatorAvailable();
        if (bioSupported) loadPasskeys();
        else passkeysLoading = false;
    });

    // Always registers the device's built-in biometric (Face ID / Touch ID / fingerprint)
    // via authenticatorAttachment: "platform".
    async function addPasskey() {
        passkeyBusy = true;
        passkeyError = "";
        try {
            const res = await authClient.passkey.addPasskey({
                name: biometricName,
                authenticatorAttachment: "platform"
            });
            if (res?.error) passkeyError = res.error.message || `Couldn't set up ${biometricName}.`;
            else await loadPasskeys();
        } catch {
            passkeyError = "Setup was cancelled.";
        } finally {
            passkeyBusy = false;
        }
    }

    async function removePasskey(id: string) {
        if (!confirm(`Remove ${biometricName}? You won't be able to sign in with it anymore.`)) return;
        passkeyBusy = true;
        passkeyError = "";
        try {
            const res = await authClient.passkey.deletePasskey({ id });
            if (res?.error) passkeyError = res.error.message || "Couldn't remove it.";
            else await loadPasskeys();
        } catch {
            passkeyError = "Couldn't remove it.";
        } finally {
            passkeyBusy = false;
        }
    }
</script>

<main
    class="mx-auto flex w-full max-w-[var(--settings-max)] grow flex-col gap-10 px-[var(--content-pad)] py-10 outline-none sm:py-14"
>
    <div class="flex justify-end">
        <Cta
            href="/"
            variant="secondary"
            size="sm"
            arrow={false}
            class="w-full justify-center whitespace-nowrap sm:w-auto"
        >
            <span class="inline-flex items-center gap-2">
                <ArrowLeft class="size-4" aria-hidden="true" />
                Back to app
            </span>
        </Cta>
    </div>

    <header class="flex flex-col gap-2.5">
        <Eyebrow>Settings</Eyebrow>
        <Heading as="h1" size="title-lg" weight={600} class="lg:text-title">Settings</Heading>
        <p class={cn(bodyBase, "max-w-prose")}>Defaults, Notion connection, and cleanup tools.</p>
    </header>

    <div class="flex flex-col gap-8">
        <form method="POST" action="?/saveExtraction" use:exEnhance>
            <SettingsSection title="Extraction" subtitle="Defaults applied to every new job." icon={Sparkles}>
                <SettingsRow
                    label="Diagnostics by default"
                    hint="Save the raw AI response alongside each result so you can review it later."
                >
                    <div class="flex w-full md:justify-start">
                        <Switch
                            checked={$exForm.diagnosticsDefault}
                            onchange={(v) => ($exForm.diagnosticsDefault = v)}
                            ariaLabel="Diagnostics"
                        />
                    </div>
                    <input
                        type="hidden"
                        name="diagnosticsDefault"
                        value={$exForm.diagnosticsDefault ? "true" : "false"}
                    />
                </SettingsRow>

                <SettingsRow
                    label="Daily image quota"
                    hint="0 = unlimited. Billed to your Cloudflare account."
                    htmlFor="dailyImageQuota"
                >
                    <TextInput
                        id="dailyImageQuota"
                        type="number"
                        name="dailyImageQuota"
                        bind:value={$exForm.dailyImageQuota}
                        min={0}
                        max={1000000}
                        class="w-full"
                    />
                    {#if $exErrors.dailyImageQuota}
                        <p class={cn(helperBase, "text-tier-failed-fg mt-1")}>{$exErrors.dailyImageQuota}</p>
                    {/if}
                </SettingsRow>

                <SettingsActions>
                    {#snippet status()}
                        {#if $exSubmitting}
                            Saving…
                        {:else if $exMessage}
                            <Check size={12} /> Saved
                        {:else}
                            <span>Applied to every new job.</span>
                        {/if}
                    {/snippet}
                    <Cta
                        type="submit"
                        size="sm"
                        variant="primary"
                        arrow={false}
                        disabled={$exSubmitting}
                        class="w-full justify-center whitespace-nowrap sm:w-auto"
                    >
                        {$exSubmitting ? "Saving…" : "Save"}
                    </Cta>
                </SettingsActions>
            </SettingsSection>
        </form>

        <SettingsSection
            title="Cloudflare account"
            subtitle="Bring your own Cloudflare account to power the AI features."
            icon={Cloud}
        >
            {#snippet header()}
                <StatusBadge
                    label={cloudflareConnected ? "Connected" : "Not connected"}
                    tone={cloudflareConnected ? "connected" : "disconnected"}
                />
            {/snippet}

            <form method="POST" action="?/saveCloudflare" use:cfEnhance class="flex flex-col gap-6">
                <SettingsRow label="API token" htmlFor="cf-token" stacked>
                    <Input
                        id="cf-token"
                        name="cloudflareToken"
                        type="password"
                        bind:value={$cfForm.cloudflareToken}
                        placeholder={maskedCloudflareToken || "v1.0-…"}
                        autocomplete="off"
                        spellcheck="false"
                        class="text-foreground focus-visible:text-foreground w-full"
                    />
                    <p class={cn(helperBase, "mt-2")}>
                        {#if cloudflareConnected}
                            Stored: <span class="text-foreground break-all">{maskedCloudflareToken}</span> — leave blank to
                            keep it.
                        {:else}
                            An API token with the <span class="text-foreground">Account · Workers AI · Read</span>
                            permission. Stored securely. You won't see it again after saving.
                        {/if}
                    </p>
                </SettingsRow>

                <SettingsRow label="Account ID" htmlFor="cf-account" stacked>
                    <Input
                        id="cf-account"
                        name="cloudflareAccountId"
                        bind:value={$cfForm.cloudflareAccountId}
                        placeholder="0123456789abcdef…"
                        autocomplete="off"
                        spellcheck="false"
                        class="text-foreground focus-visible:text-foreground w-full"
                    />
                    <p class={cn(helperBase, "mt-2")}>
                        Found in the right sidebar of any account page in the Cloudflare dashboard.
                    </p>
                </SettingsRow>

                <SettingsRow label="Model" htmlFor="cf-model" stacked>
                    <div class="flex min-w-0 items-center gap-2">
                        <button
                            type="button"
                            onclick={refreshModels}
                            disabled={refreshingModels || !cloudflareConnected}
                            title="Refresh model list"
                            aria-label="Refresh models"
                            class="text-ink-muted hover:text-foreground grid size-9 shrink-0 touch-manipulation place-items-center rounded-[9px] transition-colors disabled:opacity-40 pointer-coarse:size-11"
                        >
                            <RefreshCw class={cn("size-4", refreshingModels && "animate-spin")} aria-hidden="true" />
                        </button>
                        <Select.Root
                            type="single"
                            name="cloudflareModel"
                            items={modelSelectItems}
                            bind:value={$cfForm.cloudflareModel}
                        >
                            <Select.Trigger
                                id="cf-model"
                                class="text-foreground data-placeholder:text-muted-foreground focus-visible:text-foreground min-w-0 flex-1"
                            >
                                {#if $cfForm.cloudflareModel}
                                    <span class="block min-w-0 truncate">{selectedModelLabel}</span>
                                {:else}
                                    <span class="text-muted-foreground">Select a model</span>
                                {/if}
                            </Select.Trigger>
                            <Select.Content
                                class="w-(--bits-select-anchor-width) max-w-(--bits-select-content-available-width)"
                            >
                                {#each modelOptions as opt (opt.id)}
                                    <Select.Item
                                        value={opt.id}
                                        label={opt.label}
                                        class="*:min-w-0 *:wrap-anywhere *:whitespace-normal pointer-coarse:min-h-11"
                                    >
                                        {opt.label}
                                    </Select.Item>
                                {/each}
                            </Select.Content>
                        </Select.Root>
                    </div>
                    <p class={cn(helperBase, "mt-2")}>
                        Kimi K2.6 is recommended. Others are experimental and may be less reliable.
                    </p>
                </SettingsRow>

                {#if cfSaved}
                    <p class="text-status-connected text-caption inline-flex items-center gap-1.5" role="status">
                        <Check class="size-3.5" aria-hidden="true" /> Saved.
                    </p>
                {:else if cfSaveError}
                    <p class="text-destructive text-caption text-pretty" role="alert">{cfSaveError}</p>
                {/if}

                <SettingsActions>
                    {#snippet status()}
                        <p class={cn(helperBase, "max-w-prose")}>
                            Create a token at
                            <a
                                href="https://dash.cloudflare.com/profile/api-tokens"
                                target="_blank"
                                rel="noreferrer"
                                class="text-foreground break-all underline underline-offset-2"
                            >
                                dash.cloudflare.com/profile/api-tokens
                            </a>
                            → Create Custom Token → permission
                            <span class="text-foreground">Account · Workers AI · Read</span>.
                        </p>
                    {/snippet}
                    <Cta
                        type="submit"
                        size="sm"
                        variant="primary"
                        arrow={false}
                        disabled={$cfSubmitting}
                        class="w-full justify-center whitespace-nowrap sm:w-auto"
                    >
                        {$cfSubmitting ? "Saving…" : "Save"}
                    </Cta>
                </SettingsActions>
            </form>

            {#if cloudflareConnected}
                <div
                    class="border-hair flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between"
                >
                    <div class="min-w-0">
                        <p class={cn(bodyBase, "font-medium")}>Disconnect</p>
                        <p class={cn(helperBase, "mt-1 max-w-prose")}>
                            Removes your saved token and account ID. The AI features stay off until you reconnect.
                        </p>
                    </div>
                    <form
                        method="POST"
                        action="?/reset"
                        class="shrink-0"
                        use:enhance={() =>
                            async ({ result }) => {
                                if (result.type === "success") {
                                    location.reload();
                                } else if (result.type === "failure") {
                                    cfSaveError = (result.data?.error as string | undefined) ?? "Couldn't disconnect.";
                                }
                            }}
                        onsubmit={(e) => {
                            if (
                                !confirm(
                                    "Disconnect your Cloudflare account? The AI features will stop working until you reconnect."
                                )
                            )
                                e.preventDefault();
                        }}
                    >
                        <Cta
                            type="submit"
                            size="sm"
                            variant="secondary"
                            arrow={false}
                            class="text-destructive w-full justify-center whitespace-nowrap sm:w-auto"
                        >
                            <span class="inline-flex items-center gap-2">
                                <Trash2 class="size-3.5" aria-hidden="true" />
                                Disconnect
                            </span>
                        </Cta>
                    </form>
                </div>
            {/if}
        </SettingsSection>

        <form method="POST" action="?/saveNotion" use:nEnhance>
            <SettingsSection
                title="Notion"
                subtitle="Connect Notion to send verified usernames to your database."
                icon={FileText}
            >
                <SettingsRow
                    label="Integration token"
                    hint={maskedToken
                        ? `Stored: ${maskedToken} — leave blank to keep.`
                        : "Stored securely. You won't see it again after saving."}
                    htmlFor="notionToken"
                    stacked
                >
                    <TextInput
                        id="notionToken"
                        type="password"
                        name="notionToken"
                        bind:value={$nForm.notionToken}
                        placeholder={maskedToken || "secret_…"}
                        autocomplete="off"
                        class="w-full"
                    />
                </SettingsRow>

                <SettingsRow
                    label="Database ID"
                    hint="Found in the URL of your Notion database."
                    htmlFor="notionDatabaseId"
                    stacked
                >
                    <TextInput
                        id="notionDatabaseId"
                        name="notionDatabaseId"
                        bind:value={$nForm.notionDatabaseId}
                        class="w-full"
                    />
                </SettingsRow>

                <SettingsRow
                    label="Auto-sync verified leads"
                    hint="High- and medium-confidence results are sent to Notion automatically as a job runs."
                >
                    <div class="flex w-full md:justify-start">
                        <Switch
                            checked={$nForm.notionAutoSync}
                            onchange={(v) => ($nForm.notionAutoSync = v)}
                            ariaLabel="Auto sync"
                        />
                    </div>
                    <input type="hidden" name="notionAutoSync" value={$nForm.notionAutoSync ? "true" : "false"} />
                </SettingsRow>

                <SettingsRow
                    label="Skip profile existence check"
                    hint="Trust extracted usernames without checking the profile exists — faster, but lets dead links through. Instagram, TikTok & YouTube are checked; Facebook is always trusted."
                >
                    <div class="flex w-full md:justify-start">
                        <Switch
                            checked={$nForm.notionSkipValidation}
                            onchange={(v) => ($nForm.notionSkipValidation = v)}
                            ariaLabel="Skip validation"
                        />
                    </div>
                    <input
                        type="hidden"
                        name="notionSkipValidation"
                        value={$nForm.notionSkipValidation ? "true" : "false"}
                    />
                </SettingsRow>

                <SettingsRow
                    label="Delay between existence checks (ms)"
                    hint="Wait time between profile existence checks (ms)."
                    htmlFor="notionValidationDelayMs"
                >
                    <TextInput
                        id="notionValidationDelayMs"
                        type="number"
                        name="notionValidationDelayMs"
                        bind:value={$nForm.notionValidationDelayMs}
                        min={0}
                        max={60000}
                        class="w-full"
                    />
                </SettingsRow>

                <SettingsRow
                    label="When merging duplicates, keep"
                    hint="Which entry to keep when merging duplicate usernames in Notion."
                    htmlFor="dedupKeepStrategy"
                >
                    <Select.Root
                        type="single"
                        name="dedupKeepStrategy"
                        items={KEEP_STRATEGIES}
                        bind:value={$nForm.dedupKeepStrategy}
                    >
                        <Select.Trigger
                            id="dedupKeepStrategy"
                            class="text-foreground data-placeholder:text-muted-foreground focus-visible:text-foreground w-full min-w-0"
                        >
                            {#if $nForm.dedupKeepStrategy}
                                <span class="block min-w-0 truncate">{selectedKeepStrategyLabel}</span>
                            {:else}
                                <span class="text-muted-foreground">Keep strategy</span>
                            {/if}
                        </Select.Trigger>
                        <Select.Content
                            class="w-(--bits-select-anchor-width) max-w-(--bits-select-content-available-width)"
                        >
                            {#each KEEP_STRATEGIES as opt (opt.value)}
                                <Select.Item
                                    value={opt.value}
                                    label={opt.label}
                                    class="*:min-w-0 *:wrap-anywhere *:whitespace-normal pointer-coarse:min-h-11"
                                >
                                    {opt.label}
                                </Select.Item>
                            {/each}
                        </Select.Content>
                    </Select.Root>
                </SettingsRow>

                <SettingsActions>
                    {#snippet status()}
                        {#if $nSubmitting}
                            Saving…
                        {:else if $nMessage}
                            <Check size={12} /> Saved
                        {:else}
                            <span>Applied when syncing to Notion.</span>
                        {/if}
                    {/snippet}
                    <Cta
                        type="submit"
                        size="sm"
                        variant="primary"
                        arrow={false}
                        disabled={$nSubmitting}
                        class="w-full justify-center whitespace-nowrap sm:w-auto"
                    >
                        {$nSubmitting ? "Saving…" : "Save"}
                    </Cta>
                </SettingsActions>
            </SettingsSection>
        </form>
    </div>

    {#if bioSupported}
        <SettingsSection
            title={biometricName}
            subtitle={"Sign in with " + biometricName + " instead of Google."}
            icon={Fingerprint}
        >
            {#if passkeysLoading}
                <p class={helperBase}>Loading…</p>
            {:else if passkeys.length === 0}
                <p class={cn(helperBase, "max-w-prose")}>
                    Not set up yet. Add {biometricName} to sign in without Google.
                </p>
            {:else}
                <ul class="flex flex-col gap-2">
                    {#each passkeys as pk (pk.id)}
                        <li
                            class="border-hair bg-ink-2/40 flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5"
                        >
                            <div class="flex min-w-0 items-center gap-2.5">
                                <Fingerprint size={15} class="text-signal shrink-0" aria-hidden="true" />
                                <div class="min-w-0">
                                    <p class="text-foreground truncate text-sm font-medium">
                                        {pk.name || biometricName}
                                    </p>
                                    {#if pk.createdAt && formatDate(pk.createdAt)}
                                        <p class={metaBase}>Added {formatDate(pk.createdAt)}</p>
                                    {/if}
                                </div>
                            </div>
                            <button
                                type="button"
                                onclick={() => removePasskey(pk.id)}
                                disabled={passkeyBusy}
                                aria-label={"Remove " + biometricName}
                                class="text-ink-muted hover:text-destructive grid size-9 shrink-0 touch-manipulation place-items-center rounded-[9px] transition-colors disabled:opacity-40 pointer-coarse:size-11"
                            >
                                <Trash2 size={14} aria-hidden="true" />
                            </button>
                        </li>
                    {/each}
                </ul>
            {/if}

            {#if passkeyError}
                <p class="text-destructive text-caption text-pretty" role="alert">{passkeyError}</p>
            {/if}

            <SettingsActions>
                <Cta
                    size="sm"
                    variant="primary"
                    arrow={false}
                    disabled={passkeyBusy}
                    onclick={() => addPasskey()}
                    class="w-full justify-center whitespace-nowrap sm:w-auto"
                >
                    <span class="inline-flex items-center gap-2">
                        <Fingerprint size={14} aria-hidden="true" />
                        Set up {biometricName}
                    </span>
                </Cta>
            </SettingsActions>
        </SettingsSection>
    {/if}

    <SettingsSection title="Maintenance" subtitle="Tools for tidying up and importing old data." icon={RefreshCw}>
        <div class="flex flex-col gap-3">
            <div class="flex flex-col gap-1">
                <p class="text-foreground text-sm font-medium">Remove Notion duplicates</p>
                <p class={helperBase}>
                    Scans your whole database, keeps one of each username, and archives the rest based on your rule.
                </p>
            </div>
            <form method="POST" action="?/dedup" use:enhance>
                <SettingsActions>
                    {#snippet status()}
                        <span class={cn(metaBase, "inline-flex items-center gap-2 whitespace-nowrap")}>
                            <Switch
                                id="dryRun"
                                name="dryRun"
                                checked={dryRun}
                                onchange={(v) => (dryRun = v)}
                                ariaLabel="Dry run"
                            />
                            <label for="dryRun" class="cursor-pointer">Dry run</label>
                        </span>
                    {/snippet}
                    <Cta
                        type="submit"
                        size="sm"
                        variant="primary"
                        arrow={false}
                        class="w-full justify-center whitespace-nowrap sm:w-auto"
                    >
                        Remove duplicates
                    </Cta>
                </SettingsActions>
            </form>
        </div>

        <form
            method="POST"
            action="?/importLegacy"
            class="flex flex-col gap-3"
            use:enhance={() => {
                legacyMarkdownSubmitting = true;
                return async ({ result, update }) => {
                    legacyMarkdownSubmitting = false;
                    if (result.type === "success" && result.data?.importLegacyResult) {
                        const r = result.data.importLegacyResult as {
                            imported_markdown: number;
                            imported_notion: number;
                            skipped: number;
                        };
                        toast.success(`Imported ${r.imported_markdown + r.imported_notion} · skipped ${r.skipped}`);
                        legacyMarkdown = "";
                    } else if (result.type === "failure") {
                        const err = (result.data?.error as string | undefined) ?? "Import failed";
                        toast.error(err);
                    }
                    await update({ reset: false });
                };
            }}
        >
            <div class="flex flex-col gap-1">
                <p class="text-foreground text-sm font-medium">Import from markdown</p>
                <p class={helperBase}>
                    Paste the contents of your old <span class="">verified_usernames.md</span> file.
                </p>
            </div>
            <textarea
                name="markdown"
                rows="5"
                bind:value={legacyMarkdown}
                placeholder="Paste markdown…"
                class={inputBase}></textarea>
            <SettingsActions>
                <Cta
                    type="submit"
                    size="sm"
                    variant="secondary"
                    arrow={false}
                    class="w-full justify-center whitespace-nowrap sm:w-auto"
                    disabled={legacyMarkdownSubmitting || legacyMarkdown.trim().length === 0}
                >
                    <span class="inline-flex items-center gap-2">
                        <Upload size={13} />
                        {legacyMarkdownSubmitting ? "Importing…" : "Import markdown"}
                    </span>
                </Cta>
            </SettingsActions>
        </form>

        <form
            method="POST"
            action="?/importLegacy"
            class="flex flex-col gap-3"
            use:enhance={() => {
                legacyNotionSubmitting = true;
                return async ({ result, update }) => {
                    legacyNotionSubmitting = false;
                    if (result.type === "success" && result.data?.importLegacyResult) {
                        const r = result.data.importLegacyResult as {
                            imported_markdown: number;
                            imported_notion: number;
                            skipped: number;
                        };
                        toast.success(`Imported ${r.imported_markdown + r.imported_notion} · skipped ${r.skipped}`);
                        legacyNotionToken = "";
                        legacyNotionDatabaseId = "";
                    } else if (result.type === "failure") {
                        const err = (result.data?.error as string | undefined) ?? "Import failed";
                        toast.error(err);
                    }
                    await update({ reset: false });
                };
            }}
        >
            <div class="flex flex-col gap-1">
                <p class="text-foreground text-sm font-medium">Import from Notion</p>
                <p class={helperBase}>Bring an existing Notion database into Leads. Safe to run more than once.</p>
            </div>
            <div class="grid gap-2 sm:grid-cols-2">
                <TextInput
                    type="password"
                    name="notionToken"
                    bind:value={legacyNotionToken}
                    placeholder="secret_…"
                    autocomplete="off"
                    class="w-full"
                />
                <TextInput
                    name="notionDatabaseId"
                    bind:value={legacyNotionDatabaseId}
                    placeholder="database id"
                    class="w-full"
                />
            </div>
            <SettingsActions>
                <Cta
                    type="submit"
                    size="sm"
                    variant="secondary"
                    arrow={false}
                    class="w-full justify-center whitespace-nowrap sm:w-auto"
                    disabled={legacyNotionSubmitting ||
                        legacyNotionToken.trim().length === 0 ||
                        legacyNotionDatabaseId.trim().length === 0}
                >
                    <span class="inline-flex items-center gap-2">
                        <Upload size={13} />
                        {legacyNotionSubmitting ? "Importing…" : "Import Notion"}
                    </span>
                </Cta>
            </SettingsActions>
        </form>
    </SettingsSection>

    <SettingsSection title="Danger zone" subtitle="Destructive — confirm before clicking." icon={AlertTriangle}>
        <div class="flex flex-col gap-1">
            <p class="text-tier-failed-fg text-sm font-medium">Reset to defaults</p>
            <p class={helperBase}>
                Clears your settings, including your saved Notion and Cloudflare tokens. Jobs and leads are unaffected.
            </p>
        </div>
        <form
            method="POST"
            action="?/reset"
            use:enhance={() =>
                async ({ result }) => {
                    if (result.type === "success") {
                        toast.success("Settings reset to defaults.");
                        location.reload();
                    } else if (result.type === "failure") {
                        toast.error((result.data?.error as string | undefined) ?? "Couldn't reset settings.");
                    }
                }}
            onsubmit={(e) => {
                if (!confirm("Reset settings? This cannot be undone.")) e.preventDefault();
            }}
        >
            <SettingsActions>
                <Cta
                    type="submit"
                    size="sm"
                    variant="secondary"
                    arrow={false}
                    class="text-destructive hover:border-destructive w-full justify-center whitespace-nowrap sm:w-auto"
                >
                    <span class="inline-flex items-center gap-2">
                        <Trash2 size={13} /> Reset settings
                    </span>
                </Cta>
            </SettingsActions>
        </form>
    </SettingsSection>
</main>
