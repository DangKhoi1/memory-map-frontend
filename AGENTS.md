<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

## Skills

### `impeccable`
- **Path:** `.agents/skills/impeccable/SKILL.md`
- **When to use:** Designing, redesigning, shaping, critiquing, auditing, polishing, simplifying, hardening, animating, or otherwise improving frontend interfaces (dashboards, product UI, components, forms, settings, onboarding, empty states). Covers UX review, hierarchy, layout, typography, color, motion, UX copy, accessibility, responsive behavior, edge cases, and design system documentation (`DESIGN.md`, tokens). Not for backend-only or non-UI tasks.
- **Setup & Usage:** Read `.agents/skills/impeccable/SKILL.md` before starting UI work. Run `.agents/skills/impeccable/scripts/impeccable context` (or `.agents/skills/impeccable/scripts/impeccable.cmd context` on Windows without `sh`) once per session with cwd at the project root, then load the matching playbook in `.agents/skills/impeccable/reference/` and read `.agents/skills/impeccable/reference/craft-floor.md` immediately before any UI edit.
- **Available commands:** `shape`, `init`, `document`, `extract`, `critique`, `audit`, `polish`, `bolder`, `quieter`, `distill`, `harden`, `onboard`, `animate`, `colorize`, `typeset`, `layout`, `delight`, `overdrive`, `clarify`, `adapt`, `optimize`, `live`, `generate`.

### `hallmark`
- **Path:** `.agents/skills/hallmark/SKILL.md`
- **When to use:** Building or designing websites and new pages that look designed, not generated, or when the user explicitly names Hallmark. Never use it on an existing design unless the user names Hallmark (e.g., `/hallmark redesign <path>` or `audit <path>`).
- **Setup & Usage:** Read `.agents/skills/hallmark/SKILL.md` before building a new page. Follow the Floor rules and Flow (`Pre-flight` -> `Ask once` -> `Shape` -> `Direction` -> `Build` -> `Sweep` with `node .agents/skills/hallmark/scripts/sloplint.mjs <output> --render`).
- **Available verbs:** `<prompt>` (new page/component), `redesign <path>`, `audit <path>`.

## Quy tắc rút kinh nghiệm (Tránh lặp lại lỗi đã mắc)

1. **Không gọi `setState` đồng bộ trong `useEffect` (`react-hooks/set-state-in-effect`)**
   - Khi đọc `localStorage`, `matchMedia`, hoặc `navigator` để khởi tạo UI (theme, cài đặt mặc định, gợi ý iOS), dùng `useSyncExternalStore` với `getServerSnapshot` an toàn cho SSR thay vì `useState` + `useEffect`.
   - Khi tải dữ liệu bất đồng bộ (IndexedDB/Dexie) trong `useEffect`, định nghĩa `async function init()` bên trong `useEffect` với cờ `let cancelled = false`, và chỉ gọi `setState` sau `await`. Không gọi các hàm helper có `setState` đồng bộ trước `await` trực tiếp trong `useEffect`.
   - Khi cần reset state theo props (ví dụ `galleryIndex` khi đổi `activePhotoId`, hoặc `viewYear`/`viewMonth` khi mở date picker), dùng derived state gắn với ID hoặc cập nhật ngay trong event handler (`onClick`) thay vì `useEffect`.

2. **Không đụng `ref.current` hoặc hàm không thuần khiết trong render (`react-hooks/refs`, `react-hooks/purity`)**
   - Không gán `someRef.current = value` trực tiếp trong thân component render; luôn đặt trong `useEffect` hoặc event handler.
   - Trong cleanup của `useEffect`, sao chép `ref.current` vào biến cục bộ đầu effect nếu cần dùng lại khi unmount.
   - Không gọi `Date.now()` hay `Math.random()` trực tiếp trong render; dùng lazy initializer `useState(() => ...)` hoặc tính trong event handler (`handleSubmit`).

3. **Cấu hình `eslint.config.mjs` sạch thư mục sinh tự động**
   - Luôn ignore `.test-dist/**`, `.agents/**`, và mọi thư mục build phụ trong `globalIgnores` để `npm run lint` chạy nhanh và không quét nhầm file biên dịch.

4. **An toàn dữ liệu IndexedDB & tài nguyên trình duyệt**
   - Khóa chính `id` của ảnh trong `db.photos` phải kèm `tripId` (`${tripId}::...`) để không bị ghi đè chéo khi cùng một file ảnh được thêm vào nhiều hành trình khác nhau.
   - Tránh N+1 query khi tải thư viện hành trình: đọc `trips` và `photos` song song rồi gom nhóm theo `tripId` trong bộ nhớ.
   - Debounce các thao tác ghi IndexedDB từ ô nhập liệu liên tục (như đổi tiêu đề hành trình) và luôn giải phóng tài nguyên (`bitmap.close()` trong `finally`, `clearTimeout` khi unmount).

5. **Kiểm tra đầy đủ trước khi kết thúc**
   - Luôn chạy `npm run lint`, `npx tsc --noEmit`, và `npm test` sau khi sửa code để phát hiện sớm lỗi React compiler/hooks, type, và logic.

6. **Route động (`[id]`, `[slug]`) với `cacheComponents: true` (Next.js 16)**
   - Không đọc `use(params)` trực tiếp trong Client Component `page.tsx`; luôn tạo Server Component `page.tsx` bọc component `async` đọc `await params` bên trong `<Suspense fallback={...}>` giống mẫu `app/trips/[id]/page.tsx`.
