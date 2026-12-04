# Personal Site Plan

Dec 3, 2026 · @Melih

One dark screen: your name, one line, four links, and a monochrome chart of your GitHub contributions. It ships no JavaScript and no font files, and you can build it this afternoon with Claude Code.

## Layout

[embedded content: page layout · desktop and mobile at 25%, the column at full size

The column is exactly as wide as a year of squares, so the chart sets the page's width and everything around it stays black.

## Content

Every visible word, top to bottom. Brackets are yours to fill.

1. `Melih [last name]`
2. `a minimalist engineer who builds fast, quiet, precise things.`
3. `github   x   linkedin   email`, each word a link
4. The chart, with no month or day labels
5. `[total] contributions in the last year`

- Links point to github.com/handle, x.com/handle, linkedin.com/in/handle, and mailto:email.
- Each square's hover tooltip reads `3 contributions on Dec 2, 2026`, with `1 contribution` and `No contributions` for those cases.
- The browser tab title is your full name, and the meta description is the line.

The line drops "with a small crew" until the crew exists. Your full name goes on the page so recruiters who search for you land here.

## Visual spec

Two text colors, five grays for the chart, one monospace font, and nothing else.

| Name       | Hex     | Used for                                              |
| ---------- | ------- | ----------------------------------------------------- |
| Background | #0a0a0a | Page and browser theme color                          |
| Text       | #ededed | Name, hovered links                                   |
| Muted      | #8a8a8a | Line, links, caption (5.7:1 contrast, passes WCAG AA) |
| Level 0    | #1b1b1b | Days with no contributions                            |
| Level 1    | #474747 | FIRSTQUARTILE days                                    |
| Level 2    | #777777 | SECONDQUARTILE days                                   |
| Level 3    | #ababab | THIRDQUARTILE days                                    |
| Level 4    | #e2e2e2 | FOURTHQUARTILE days                                   |
| Hover      | #ffffff | Hovered square                                        |

The five levels sit 20 steps apart in perceived lightness (L 10, 30, 50, 70, 90), so neighboring levels never blur together.

| Element | Style | Space below |
| --- | --- | --- |
| Name | 14px, weight 500, text color | 4px |
| Line | 14px, muted | 16px |
| Links | 14px, muted, 16px apart, text color on hover over 150ms | 48px |
| Chart | 10px squares, 3px gaps, square corners | 12px |
| Caption | 12px, muted | 4px, reserved for the engine line |

- Font: `ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace`, so there are no font files. Line height 1.6. Lowercase everything except your name.
- Width: the column is exactly the chart's width, weeks × 13 − 3 px (686px for 53 weeks). It is centered on the page and left-aligned inside.
- Height: vertically centered, nudged up with `padding-bottom: 10vh` so it sits at the optical center.
- Mobile: 24px side padding. The chart's container clips the oldest weeks on the left (`overflow: hidden`, `justify-content: flex-end`, SVG `flex-shrink: 0`), leaving the newest 25 weeks visible at 375px. No horizontal scroll.
- Motion: on load, each week's column fades in left to right, 8ms apart and 400ms each, under a second in total. Off under `prefers-reduced-motion`.
- Details: `color-scheme: dark`, a `theme-color` meta tag set to the background, inverted `::selection`, a 1px text-color focus outline for keyboard users, and an SVG favicon of one level 4 square.
- Budget: no JavaScript, no font files, HTML under 50 KB before compression (a full year of squares measures about 42 KB), and 100 in every Lighthouse category.
- Exception (added Dec 3, 2026): one small inline script runs the chart's hover box. It loads no file, so the network tab still shows no JavaScript, and with JavaScript off each square keeps its native tooltip.

## Stack and data

Astro builds the page from GitHub's API once a day, and GitHub Pages serves the result. There is no server, no database, and no client code.

- **Framework:** Astro with static output, its default. Astro ships no JavaScript unless a component asks for it, and this page has none.
- **Data:** one GraphQL request at build time, authorized with the token in `GH_CONTRIB_TOKEN`.

```graphql
query ($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays { date weekday contributionCount contributionLevel }
        }
      }
    }
  }
}
```

- **Mapping:** `contributionLevel` picks the gray, from `NONE` through `FOURTH_QUARTILE`, which are GitHub's quartiles of your own active days. Each week is a `<g>` shifted right by week × 13, and each day a `<rect>` at y = weekday × 13. Sunday is 0, so partial first and last weeks line up.
- **Token:** Actions needs no personal token. Add `GH_CONTRIB_TOKEN: ${{ secrets.GITHUB_TOKEN }}` under the Astro step's `env:` block, the same default token [snk](https://github.com/Platane/snk/blob/main/action.yml) uses to read calendars. Locally, put the output of `gh auth token` in a gitignored `.env`, and never prefix the name with `PUBLIC_`.
- **Private work:** on your profile, open Contribution settings above the calendar and turn on Private contributions. The chart then counts private work without naming repos.
- **Hosting:** name the repo `[username].github.io`, set `site` to `https://[username].github.io`, and skip `base`. In the repo's Pages settings, set the source to GitHub Actions, then use the workflow from [Astro's guide](https://docs.astro.build/en/guides/deploy/github/) as written.
- **Refresh:** add a `schedule` trigger with `cron: "0 8 * * *"` beside the guide's push and manual triggers. It runs at 08:00 UTC, about midnight Pacific.
- **Failure:** if the API call fails, fail the build. Pages keeps serving the last good deploy, so the site never shows an empty chart.
- **Watch out:** GitHub disables scheduled workflows in public repos after 60 days with no activity. Any commit resets the clock, and Enable workflow in the Actions tab revives a disabled one.

## Build order for today

About 2.5 hours in five steps. Commit at the end of each one, which also starts filling your chart.

- [x] Setup, 15 min: turn on private contributions, create the `[username].github.io` repo, and scaffold Astro's minimal template. Done when the dev server runs.
- [x] Layout with fake data, 45 min: build the page and chart from a generated year of fake levels. Done when it matches the layout mock at 1440px and 375px wide.
- [x] Live data, 30 min: add the GraphQL fetch and the level mapping. Done when the chart matches your profile graph on github.com, square for square.
- [x] Deploy, 30 min: add Astro's Pages workflow with the token and the daily schedule. Done when a manual run updates the live URL.
- [x] Polish, 30 min: reveal animation, favicon, meta tags, Lighthouse. Done when the live site scores 100s and shows no JavaScript in the network tab (the dev server adds its own scripts, so test the live one).

## Claude Code kickoff prompt

Export this doc as Markdown, save it in the repo as `PLAN.md`, and paste this into Claude Code.

```text
Build my personal site exactly as PLAN.md specifies.

Hard rules:
- Astro, static output. No client-side JavaScript and no font files.
- One page. Copy, colors, sizes and spacing come from PLAN.md, not your defaults.
- The chart is an inline SVG built at build time from GitHub's GraphQL contribution calendar: one <g> per week shifted by week * 13, one <rect> per day at y = weekday * 13 (Sunday is 0), the gray picked by contributionLevel, and a <title> on each square for its tooltip.
- Read the token from GH_CONTRIB_TOKEN at build time only. Never prefix it with PUBLIC_.
- On narrow screens, clip the oldest weeks on the left so the newest stay visible. No horizontal scroll.
- If the GitHub request fails, fail the build. Never render an empty chart.
- Deploy with the workflow from Astro's GitHub Pages guide, plus a daily schedule at 08:00 UTC.

Work through the Build order one step at a time. After each step, stop and tell me how to check it.
```

## Later and open questions

- Engine line: once the C++ engine has a number, add one line under the caption in the caption's style, such as `matching engine: [n] orders/sec`. Its 4px slot is already in the spacing table.
- Custom domain: add a `public/CNAME` file, point DNS at GitHub Pages, and change `site` to the domain. Do it once the site is live.
- Open: your last name, GitHub username, and X and LinkedIn handles.
- Open: which email to publish. A personal address outlives your school one.
- Open: add `cs at uc irvine` under your name? It helps recruiters and costs one line.

## Sources

- [GitHub GraphQL reference: Users (ContributionCalendar, ContributionCalendarDay, ContributionLevel)](https://docs.github.com/en/graphql/reference/users)
- [GitHub Docs: Manage visibility settings for private contributions](https://docs.github.com/en/account-and-profile/how-tos/contribution-settings/manage-visibility-settings-for-private-contributions-and-achievements)
- [GitHub Docs: Disabling and enabling a workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows)
- [Astro Docs: Deploy your Astro site to GitHub Pages](https://docs.astro.build/en/guides/deploy/github/)
- [Platane/snk action.yml: the default workflow token reads contribution calendars](https://github.com/Platane/snk/blob/main/action.yml)
