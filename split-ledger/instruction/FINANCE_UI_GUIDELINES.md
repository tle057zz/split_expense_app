# Finance App — UI & CSS Guidelines

## 1. Objective

Build a modern, responsive expense-sharing web application inspired by Splitwise, with a distinctive visual identity. Prioritize clarity, trust, accessibility, and fast expense entry. The interface should feel like a polished fintech product, not a generic admin template.

Apply these instructions consistently across existing and new pages. Preserve existing business logic, routes, API contracts, and financial calculations when restyling. Inspect the existing frontend stack before installing dependencies; do not migrate frameworks solely for styling.

## 2. Recommended frontend stack

For a React or Next.js application:

| Purpose | Package |
| --- | --- |
| Styling | Tailwind CSS |
| Core UI components | shadcn/ui |
| Optional decorative components | Magic UI |
| Icons | Lucide React |
| Charts | Recharts |
| Animation | Motion |
| Toast notifications | Sonner |
| Typography | Plus Jakarta Sans or Inter |

If Tailwind is already configured, initialize shadcn/ui only if it is not present:

```bash
npx shadcn@latest init
npx shadcn@latest add button card badge dialog input select avatar table tabs chart separator sheet sonner dropdown-menu tooltip skeleton
npm install lucide-react recharts motion
```

Use the project's existing package manager and framework-specific setup. Follow the official installation documentation if Tailwind is not configured. Magic UI is optional: add only the individual components actually needed. If the project is not React-based, use compatible equivalents rather than introducing React just for decoration.

References: [Tailwind CSS](https://tailwindcss.com/docs), [shadcn/ui](https://ui.shadcn.com/docs/installation), [Magic UI](https://magicui.design/), [Lucide](https://lucide.dev/), [Recharts](https://recharts.org/), [Motion](https://motion.dev/).

## 3. Design direction

- Light mode first, with a neutral background, white cards, and emerald accents.
- Use generous whitespace, strong typography, soft shadows, subtle borders, and consistent rounded corners.
- Use a dark emerald feature card for the primary net balance.
- Keep decorative gradients and animations limited to meaningful areas; avoid excessive glassmorphism, neon effects, or animated backgrounds behind financial data.
- Use consistent icons and labels. Avoid emoji as primary application icons.
- Do not copy Splitwise branding or logos.

## 4. Design tokens

Use semantic CSS variables as the source of truth. Map these to Tailwind/shadcn theme tokens as appropriate for the installed version. Do not scatter hard-coded colors throughout components.

| Token | Light | Dark (optional) |
| --- | --- | --- |
| Background | `#F8FAFC` | `#0F172A` |
| Surface | `#FFFFFF` | `#1E293B` |
| Muted surface | `#F1F5F9` | `#334155` |
| Primary action | `#047857` | `#34D399` |
| Primary hover | `#065F46` | `#6EE7B7` |
| Primary foreground | `#FFFFFF` | `#064E3B` |
| Balance card | `#064E3B` | `#064E3B` |
| Positive text | `#047857` | `#6EE7B7` |
| Negative text | `#B91C1C` | `#FCA5A5` |
| Warning text | `#92400E` | `#FCD34D` |
| Main text | `#0F172A` | `#F8FAFC` |
| Secondary text | `#475569` | `#CBD5E1` |
| Border | `#E2E8F0` | `#475569` |

### Global CSS foundation

Add or adapt this to the existing global stylesheet. Retain framework imports and existing theme mappings. Do not replace them blindly.

```css
:root {
  color-scheme: light;
  --app-bg: #f8fafc;
  --app-surface: #ffffff;
  --app-muted: #f1f5f9;
  --app-text: #0f172a;
  --app-text-muted: #475569;
  --app-border: #e2e8f0;
  --app-primary: #047857;
  --app-primary-hover: #065f46;
  --app-primary-fg: #ffffff;
  --app-balance: #064e3b;
  --app-positive: #047857;
  --app-negative: #b91c1c;
  --app-warning: #92400e;
  --radius-control: 10px;
  --radius-card: 16px;
  --shadow-card: 0 2px 8px rgb(15 23 42 / 0.05);
  --font-app: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif;
}

.dark {
  color-scheme: dark;
  --app-bg: #0f172a;
  --app-surface: #1e293b;
  --app-muted: #334155;
  --app-text: #f8fafc;
  --app-text-muted: #cbd5e1;
  --app-border: #475569;
  --app-primary: #34d399;
  --app-primary-hover: #6ee7b7;
  --app-primary-fg: #064e3b;
  --app-positive: #6ee7b7;
  --app-negative: #fca5a5;
  --app-warning: #fcd34d;
  --shadow-card: 0 2px 8px rgb(0 0 0 / 0.2);
}

*, *::before, *::after { box-sizing: border-box; }

body {
  margin: 0;
  background: var(--app-bg);
  color: var(--app-text);
  font-family: var(--font-app);
  font-size: 14px;
  line-height: 1.55;
}

button, input, select, textarea { font: inherit; }

:focus-visible {
  outline: 2px solid var(--app-primary);
  outline-offset: 3px;
}

.finance-card {
  min-width: 0;
  padding: 24px;
  border: 1px solid var(--app-border);
  border-radius: var(--radius-card);
  background: var(--app-surface);
  box-shadow: var(--shadow-card);
}

.balance-card {
  background: var(--app-balance);
  color: #fff;
  border-color: transparent;
}

.money { font-variant-numeric: tabular-nums lining-nums; }
.money-positive { color: var(--app-positive); }
.money-negative { color: var(--app-negative); }
.balance-card .money { color: #fff; }
.muted-text { color: var(--app-text-muted); }

.primary-button {
  min-height: 44px;
  padding: 10px 18px;
  border: 1px solid transparent;
  border-radius: var(--radius-control);
  background: var(--app-primary);
  color: var(--app-primary-fg);
  font-weight: 600;
  cursor: pointer;
  transition: background-color 150ms ease;
}
.primary-button:not(:disabled):hover { background: var(--app-primary-hover); }
.primary-button:disabled { opacity: 0.55; cursor: not-allowed; }

.dashboard-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

@media (max-width: 1023px) {
  .dashboard-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 639px) {
  .dashboard-grid { grid-template-columns: minmax(0, 1fr); }
  .finance-card { padding: 16px; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

Load the selected font through the project's existing font-loading mechanism. Keep the system font fallback. Apply dark mode only if it is supported across all components and tested.

## 5. Typography and spacing

| Element | Size / weight |
| --- | --- |
| Page heading | 28–32px / 700 |
| Section heading | 18–20px / 600 |
| Primary balance | 32–40px / 700 |
| Secondary amount | 22–28px / 600 |
| Body | 14–16px / 400 |
| Labels and metadata | 12–14px / 500 |

Use a 4px spacing scale (4, 8, 12, 16, 24, 32, 48px). Cards should have 16px radii, controls 10px radii, and avatars circular radii. Use tabular numerals for amounts. Right-align numeric table columns.

## 6. Application layout

Desktop: a 240–264px sidebar, a top header, and a fluid main content area capped around 1440px. Use 24–32px content padding. Tablet: compact navigation with a collapsible sidebar. Mobile: bottom navigation (Home, Groups, Activity, Profile), 16px padding, stacked cards and a clearly visible Add expense action. Account for safe-area insets and fixed navigation so content is never covered.

Dashboard structure:

```text
Header: greeting | search (if implemented) | notifications | profile

Overview
[ Net balance ] [ You are owed ] [ You owe ]

[ Spending trend                 ] [ Expense breakdown ]

[ Recent expenses                                      ]
[ Active groups                                         ]
```

Show the most important financial information before secondary charts. On narrow screens, put net balance first and retain the expense action within easy reach.

## 7. Page and component requirements

| Page / component | Design instructions |
| --- | --- |
| Dashboard | Net balance feature card, debt/credit summaries, recent activity, spending trends, quick actions. |
| Groups | Group cards with icon/avatar, name, member count, user's balance, and recent activity. |
| Group details | Member avatars, outstanding balances, expense list, and Add expense / Settle up actions. |
| Expense list | Date, category icon, description, group, payer, amount, and user's share/balance. Responsive table on desktop, list on mobile. |
| Add expense | Clear amount/currency input, description, payer, participants, date, category, and split method. Show calculated shares before saving. |
| Settle up | Show recipient, currency, exact amount and confirmation. Distinguish recording a settlement from executing a real payment. |
| Activity | Chronological timeline with understandable descriptions and dates. |
| Analytics | Date filters, category donut chart, monthly spending trend, and accessible data summaries. |
| Profile/settings | Simple grouped forms, preferences, and account actions. |
| Authentication | Centered form card, clear errors, labeled fields, minimal decoration. |

Use shadcn/ui components for buttons, cards, dialogs, sheets, tables, dropdowns, forms, and tooltips. Reuse common components such as `BalanceCard`, `ExpenseRow`, `GroupCard`, `CurrencyAmount`, `EmptyState`, `AppSidebar`, and `MobileNav`. Avoid duplicate component styles.

## 8. Financial display rules

- Positive net balance: green and explicit wording such as **You are owed**.
- Negative net balance: red and explicit wording such as **You owe**.
- Zero balance: neutral wording such as **All settled**.
- Show transaction totals separately from the current user's share. Do not treat every expense as debt or every received payment as income.
- Use `Intl.NumberFormat` with the transaction's actual currency and appropriate locale. Do not assume every amount is USD or has two decimal places.
- Do not sum amounts across currencies without an explicit conversion method and clearly labeled reporting currency.
- Never calculate money using animation values or presentation-only rounded figures. Preserve authoritative backend amounts.
- Do not rely on color alone: use labels, signs, and icons. Avoid red/green-only distinctions in charts.
- Do not display fake trends, financial figures, or hard-coded sample data as if they were real. Use explicit demo states or empty states when data is unavailable.

## 9. Charts, icons, and motion

Use Recharts for category spending (donut), monthly expenses (bar/line), and balance trends (line) where the underlying data supports them. Include currency-aware tooltips, clear labels, an accessible summary or table, and responsive containers with defined height. Avoid 3D charts and cluttered legends.

Use Lucide icons consistently: `Wallet`, `Users`, `Receipt`, `LayoutDashboard`, `ArrowUpRight`, `ArrowDownLeft`, `Plus`, `Settings`, `Utensils`, `Plane`, `House`, and `ShoppingCart`. Decorative icons should be hidden from assistive technology; icon-only controls require accessible labels.

Use CSS transitions or Motion for 150–250ms hover/focus transitions, subtle dialog entry, and small list transitions. Optionally use Magic UI for a subtle border or number ticker on the overview card. Keep exact monetary values available without animation, honor reduced-motion preferences (including Motion components), and never animate every card on every refresh.

## 10. Forms, loading, and feedback

- Keep primary actions prominent and secondary actions visually quieter.
- Use visible labels and inline validation; show errors beside the relevant fields.
- Show loading skeletons that resemble final component geometry; do not flash zero balances while requests are pending.
- Provide useful empty states with appropriate next actions.
- Use Sonner toasts for confirmed successful operations and errors. Show success only after the operation succeeds.
- Disable duplicate submissions while saving. Preserve form input when a request fails.
- Use confirmation dialogs for destructive actions; do not rely on hover-only controls.

## 11. Accessibility and responsiveness

Target WCAG AA color contrast (at least 4.5:1 for ordinary text, 3:1 for large text and applicable UI indicators). Verify actual foreground/background combinations, including disabled, hover, and dark mode states. Ensure visible keyboard focus, semantic markup, correctly labeled inputs, dialog focus management, and logical tab order. Aim for 44px touch targets. Test at 320, 375, 768, 1024 and 1440px widths, keyboard-only interaction, reduced motion and zoom. Handle long names, large monetary amounts and local currency formats without clipped content. Use horizontal scrolling only where necessary for complex tables, not for the entire page.

## 12. Implementation order and acceptance criteria

1. Inspect the current codebase and identify existing styling, routes, component patterns and dependencies.
2. Establish theme tokens, typography and global styles.
3. Build or refine shared layout, navigation and reusable components.
4. Style dashboard, groups, expenses, settlement and activity flows.
5. Add charts, icons and restrained decoration only where useful.
6. Implement loading, empty, error, disabled and success states.
7. Test responsive layouts, accessibility, and existing functionality; run the project's lint, type-check, build and tests where available.

A successful implementation has consistent design tokens, no unintended horizontal scrolling, clearly distinguishable balances, accurate currency display, accessible controls, reusable components, and no regressions to expense splitting or settlement behavior. Do not add backend functionality, payment integrations or unsupported UI actions solely as part of this styling task.
