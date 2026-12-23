# TFT Trainer --- Project Plan

> **Mục tiêu:** Xây dựng ứng dụng web luyện tập roll tướng Teamfight
> Tactics (TFT), ưu tiên **Standard Mode** trước. Ứng dụng mô phỏng vòng
> lặp roll shop, mua/bán tướng, quản lý vàng, bench/board và tiến trình
> nâng cấp tướng; đồng thời ghi nhận hành vi để thống kê cơ hội bị bỏ lỡ
> (Missed Opportunities), tốc độ thao tác và hiệu quả sử dụng tài
> nguyên.

------------------------------------------------------------------------

## 1. Product Overview

### 1.1. Product vision

TFT Trainer giúp người chơi luyện kỹ năng roll shop và ra quyết định
trong điều kiện giới hạn thời gian/vàng. Trải nghiệm cần gần với TFT
client ở bố cục và nhịp tương tác, nhưng hệ thống luật, dữ liệu tướng và
giao diện phải được thiết kế theo hướng có thể thay đổi theo Set/patch.

### 1.2. Product principles

1.  **Gameplay fidelity:** hành vi shop, giá mua, roll, level và nâng
    cấp phải nhất quán với ruleset đang mô phỏng.
2.  **Measurement integrity:** chỉ kết luận những gì hệ thống quan sát
    được; không suy đoán người chơi đã nhìn thấy hoặc nhận diện tướng.
3.  **Deterministic replay:** mỗi session có seed và event log để tái
    hiện lỗi hoặc phân tích kết quả.
4.  **Data-driven:** dữ liệu tướng, cost, pool và shop odds không
    hard-code rải rác trong UI.
5.  **Separation of concerns:** game engine độc lập với React/UI và
    analytics.
6.  **Progressive scope:** hoàn thiện Standard Mode trước, sau đó mới mở
    rộng Recognition Mode.

### 1.3. Initial release scope

**In scope** - Standard Mode playable end-to-end. - Cấu hình scenario
trước khi bắt đầu. - Shop 5 slot, roll, mua/bán, bench, board và nâng
cấp tướng. - Gold economy cơ bản, level và shop odds theo ruleset cấu
hình. - Lock shop nếu được bật trong ruleset. - Timer, kết thúc session
và màn hình kết quả. - Opportunity tracking và thống kê Miss. - Event
log, seed và replay/debug cơ bản. - Responsive layout cho desktop;
tablet là mục tiêu phụ.

**Out of scope for MVP** - Multiplayer hoặc đồng bộ realtime. - Tài
khoản, leaderboard toàn cầu và social features. - Mô phỏng toàn bộ
combat, augment, carousel, PvE/PvP và mọi hệ thống TFT. - Recognition
Mode, image classification hoặc computer vision. - Tự động cập nhật dữ
liệu live từ Riot API. - Mobile-first gameplay hoàn chỉnh.

------------------------------------------------------------------------

## 2. Users and Core Use Cases

### 2.1. Primary user

Người chơi TFT muốn luyện khả năng roll tìm tướng mục tiêu, quản lý vàng
và ra quyết định nhanh trong một khoảng thời gian giới hạn.

### 2.2. Core use cases

-   Người chơi chọn level, thời gian, vàng ban đầu và tướng mục tiêu.
-   Người chơi bắt đầu round và roll shop.
-   Người chơi mua tướng mục tiêu hoặc tướng khác, bán tướng, quản lý
    bench/board.
-   Engine cập nhật vàng, shop, champion copies và upgrade.
-   Hệ thống ghi nhận target xuất hiện trong shop và cách người chơi xử
    lý cơ hội đó.
-   Khi hết giờ hoặc người chơi kết thúc, hệ thống tổng hợp hiệu suất.
-   Người chơi xem lại các chỉ số và lịch sử thao tác để biết mình cần
    cải thiện điều gì.

------------------------------------------------------------------------

## 3. Functional Requirements

### FR-01 --- Scenario Configuration

Cho phép cấu hình session trước khi chơi.

  -----------------------------------------------------------------------
  Field                   Mô tả                   Validation / default đề
                                                  xuất
  ----------------------- ----------------------- -----------------------
  Duration                Thời lượng round        15--300 giây; default
                                                  60

  Starting Gold           Vàng ban đầu            Số nguyên không âm;
                                                  default 50

  Gold Cap                Giới hạn vàng           Số nguyên dương; không
                                                  thấp hơn Starting Gold
                                                  nếu áp dụng cap ngay

  Level                   Level ban đầu           Theo range của ruleset;
                                                  default 7

  Target Champions        Danh sách tướng mục     Ít nhất 1 target
                          tiêu                    

  Target Copies           Số bản sao cần đạt      Số nguyên dương;
                                                  default 3

  Objective               Mục tiêu luyện tập      Find / 2-star / 3-star
                                                  / Multiple targets /
                                                  Gold efficiency

  Difficulty              Độ khó                  Easy / Normal / Hard /
                                                  Custom

  Max Rolls               Giới hạn số lần roll    Optional

  Gold Budget             Ngân sách vàng dành cho Optional
                          roll                    

  Bench Capacity          Sức chứa bench          Theo ruleset

  Champion Pool           Pool được dùng          Set/preset hoặc custom

  Random Seed             Seed sinh shop          Auto-generate hoặc nhập
                                                  để replay
  -----------------------------------------------------------------------

**Acceptance criteria** - Không thể bắt đầu nếu chưa chọn target hợp
lệ. - Validation hiển thị cạnh field tương ứng. - Scenario được
serialize thành một object độc lập với UI. - Có thể lưu preset cục bộ và
nạp lại.

### FR-02 --- Shop System

-   Mỗi shop có 5 slot.
-   Roll tiêu hao số vàng được định nghĩa trong ruleset (không hard-code
    ở component).
-   Shop được sinh theo level odds và champion pool.
-   Có thể mua champion từ slot nếu đủ vàng và còn chỗ chứa hợp lệ.
-   Sau khi mua, slot được đánh dấu đã mua hoặc shop cập nhật theo quy
    tắc đã chọn.
-   Có thể lock/unlock shop nếu feature được bật.
-   Mỗi lần tạo shop có `rollId` tăng đơn điệu trong session.

**Acceptance criteria** - Không thể roll khi không đủ vàng hoặc đã chạm
max rolls. - Không thể mua một slot đã mua. - Mọi giao dịch cập nhật
gold và inventory theo transaction nguyên tử. - Cùng ruleset + seed +
action sequence phải cho cùng kết quả.

### FR-03 --- Champion Inventory, Bench and Board

-   Hiển thị bench và board.
-   Mua tướng đưa bản sao vào vị trí hợp lệ.
-   Người chơi có thể bán tướng; số vàng hoàn lại tuân theo ruleset.
-   Hỗ trợ chuyển tướng giữa bench và board.
-   Ngăn thao tác nếu vị trí đích không hợp lệ.
-   Giới hạn số unit trên board theo level/ruleset.
-   Hiển thị số lượng bản sao và cấp sao.

### FR-04 --- Upgrade System

-   Ba bản sao 1-star cùng champion có thể ghép thành 2-star.
-   Ba bản sao 2-star cùng champion có thể ghép thành 3-star.
-   Upgrade phải được xử lý ở game engine, không phụ thuộc animation.
-   UI chỉ phản ánh kết quả state đã commit.
-   Cần định nghĩa rõ thứ tự chọn unit bị consume và vị trí unit sau
    upgrade.

### FR-05 --- Economy and Level

-   Quản lý gold, roll cost, purchase cost, sell value và XP.
-   Cho phép mua XP nếu được bật trong scenario.
-   Level ảnh hưởng đến shop odds.
-   Economy rules được version hóa theo ruleset.
-   Nếu MVP chưa mô phỏng interest/streak/passive income, phải ghi rõ
    trong UI rằng đây là training ruleset rút gọn.

### FR-06 --- Timer and Session Lifecycle

Session state: - `READY`: scenario hợp lệ, chưa bắt đầu. - `RUNNING`:
đang luyện tập. - `PAUSED`: tạm dừng nếu pause được bật. - `COMPLETED`:
hết giờ hoặc đạt điều kiện hoàn thành. - `ABORTED`: người chơi chủ động
thoát.

Yêu cầu: - Timer dùng monotonic elapsed-time logic ở runtime; không phụ
thuộc số lần render. - Khi session kết thúc, chặn action gameplay mới. -
Kết quả cuối cùng được tính từ event/state đã commit. - Refresh trình
duyệt không được âm thầm tạo session mới; MVP có thể khôi phục session
từ local persistence.

### FR-07 --- Analytics and Results

Dashboard kết quả cần có:

**Outcome** - Target copies acquired. - Target copies remaining. -
Objective completed / not completed. - Gold spent, gold remaining. -
Total rolls. - Rolls per minute. - Gold per target copy.

**Opportunity metrics** - Total opportunities. - Purchased
opportunities. - Missed opportunities. - Blocked opportunities. -
Expired opportunities. - Delayed purchases. - Wrong-purchase behavior
events (nếu bật policy).

**Timing metrics** - Average / median / best / slowest shop response
latency. - Average time from target appearance to purchase. - Session
duration. - Action counts by type.

**Per-champion breakdown** - Số lần target xuất hiện. - Số lần được
mua. - Số lần bị miss. - Tỷ lệ chuyển đổi opportunity → purchase. - Thời
gian phản hồi trung vị.

Không gọi `shop response latency` là thời gian nhận diện chính xác: hệ
thống không biết người chơi đã thực sự nhìn thấy hoặc nhận diện target ở
thời điểm nào.

------------------------------------------------------------------------

## 4. Miss and Opportunity Classification

### 4.1. Definition

Một **Opportunity** là một lần champion mục tiêu xuất hiện trong shop và
có thể được theo dõi từ thời điểm shop được render/commit cho đến khi
được mua, shop bị refresh hoặc session kết thúc.

Cần chốt granularity: - **Per slot:** mỗi slot chứa target là một
opportunity riêng. Phù hợp phân tích thao tác theo vị trí. - **Per
champion per shop:** nếu cùng một champion xuất hiện ở nhiều slot trong
cùng shop, gộp thành một opportunity. Phù hợp khi mục tiêu là mua ít
nhất một bản sao từ shop đó.

**MVP recommendation:** dùng `per slot` trong raw event/opportunity data
để không mất thông tin; analytics có thể cung cấp thêm grouped view theo
champion/shop.

### 4.2. Opportunity lifecycle

``` text
OPEN
 ├── target được mua thành công ──> PURCHASED
 ├── shop bị refresh khi target còn ──> MISSED
 ├── session hết giờ khi target còn ──> EXPIRED
 └── không thể mua do constraint ──> BLOCKED (có thể quay lại OPEN)
```

`BLOCKED` nên lưu nguyên nhân và không tự động tính là Miss. Nếu
constraint được giải quyết trong khi shop vẫn còn, opportunity có thể
trở lại `OPEN`.

### 4.3. Classification rules

  --------------------------------------------------------------------------------
  Classification                Trigger quan sát được                Có tính Miss?
  ----------------------------- --------------------- ----------------------------
  `MISSED_REFRESH`              Người chơi refresh                              Có
                                shop khi còn target   
                                chưa mua              

  `PURCHASED`                   Mua target thành công                        Không

  `BLOCKED_INSUFFICIENT_GOLD`   Không đủ vàng để mua                         Không

  `BLOCKED_BENCH_FULL`          Bench đầy và không có                        Không
                                vị trí hợp lệ         

  `EXPIRED_TIMER`               Timer kết thúc khi                       Báo riêng
                                target còn trong shop 

  `DELAYED_PURCHASE`            Target được mua sau            Không; metric riêng
                                một khoảng latency    
                                vượt ngưỡng           

  `WRONG_PURCHASE`              Mua champion khác        Event hành vi; không đóng
                                trong khi target vẫn                   opportunity
                                còn                   

  `PURCHASE_FAILED`             Click mua nhưng              Không; lưu lỗi cụ thể
                                transaction thất bại  
  --------------------------------------------------------------------------------

**Important:** `WRONG_PURCHASE` không đồng nghĩa với miss. Target vẫn có
thể được mua sau đó. Chỉ đóng opportunity khi có terminal event như
`PURCHASED`, `MISSED_REFRESH` hoặc `EXPIRED_TIMER`.

### 4.4. Metric definitions

-   `total_opportunities`: số opportunity hợp lệ được tạo.
-   `purchased_opportunities`: số opportunity kết thúc ở PURCHASED.
-   `missed_opportunities`: số opportunity kết thúc ở MISSED_REFRESH.
-   `expired_opportunities`: số opportunity kết thúc ở EXPIRED_TIMER.
-   `blocked_opportunities`: số opportunity có ít nhất một khoảng thời
    gian bị blocked; nên báo cả số lượng và duration.
-   `purchase_rate = purchased_opportunities / total_opportunities`.
-   `miss_rate = missed_opportunities / (purchased_opportunities + missed_opportunities)`;
    hiển thị mẫu số rõ ràng và không gộp EXPIRED/BLOCKED vào mẫu số này.
-   `shop_response_latency`: thời gian từ shop commit đến hành động liên
    quan đầu tiên. Đây là behavioral latency, không phải recognition
    latency.
-   `time_to_purchase`: thời gian từ target appearance đến successful
    purchase.

Mỗi opportunity chỉ được tính một lần trong các trạng thái kết thúc.
Không cộng `DELAYED_PURCHASE` hoặc `WRONG_PURCHASE` vào tổng Miss.

------------------------------------------------------------------------

## 5. Event Tracking Design

### 5.1. Event types

``` ts
type TrainingEventType =
  | "SESSION_STARTED"
  | "SESSION_PAUSED"
  | "SESSION_RESUMED"
  | "SESSION_COMPLETED"
  | "SHOP_GENERATED"
  | "SHOP_LOCKED"
  | "SHOP_UNLOCKED"
  | "SHOP_REFRESHED"
  | "CHAMPION_PURCHASE_ATTEMPTED"
  | "CHAMPION_PURCHASED"
  | "PURCHASE_FAILED"
  | "CHAMPION_SOLD"
  | "UNIT_MOVED"
  | "CHAMPION_UPGRADED"
  | "XP_PURCHASED"
  | "LEVEL_CHANGED"
  | "OPPORTUNITY_OPENED"
  | "OPPORTUNITY_BLOCKED"
  | "OPPORTUNITY_REOPENED"
  | "OPPORTUNITY_PURCHASED"
  | "OPPORTUNITY_MISSED"
  | "OPPORTUNITY_EXPIRED";
```

### 5.2. Event schema

``` ts
interface TrainingEvent {
  id: string;
  sessionId: string;
  sequence: number;
  type: TrainingEventType;
  timestamp: number;       // wall-clock timestamp for display/audit
  elapsedMs: number;       // monotonic session elapsed time
  rollId?: number;
  championId?: string;
  slotIndex?: number;
  opportunityId?: string;
  goldBefore?: number;
  goldAfter?: number;
  metadata?: Record<string, unknown>;
}
```

### 5.3. Event processing pipeline

``` text
User Action
    |
    v
Command Handler
    |
    v
Game State Engine  ----> State Validation
    |
    v
Committed Domain Event
    |
    +----> Opportunity Manager
    |
    +----> Analytics Projector
    |
    +----> Event Log / Replay
    |
    v
UI State
```

Không ghi event `CHAMPION_PURCHASED` trước khi engine xác nhận
transaction thành công. Các action thất bại phải tạo `PURCHASE_FAILED`
với reason code.

### 5.4. Example: detect target opportunities

``` ts
interface ShopSlot {
  championId: string;
  slotIndex: number;
}

function detectTargetOpportunities(
  shop: ShopSlot[],
  targetIds: Set<string>,
  sessionId: string,
  rollId: number,
) {
  return shop
    .filter(slot => targetIds.has(slot.championId))
    .map(slot => ({
      id: `${sessionId}:${rollId}:${slot.slotIndex}`,
      sessionId,
      rollId,
      slotIndex: slot.slotIndex,
      championId: slot.championId,
      status: "OPEN" as const,
    }));
}
```

------------------------------------------------------------------------

## 6. Non-Functional Requirements

  -----------------------------------------------------------------------
  ID                      Requirement             MVP target
  ----------------------- ----------------------- -----------------------
  NFR-01                  Responsiveness          Gameplay input phản hồi
                                                  tức thời trong điều
                                                  kiện local

  NFR-02                  Determinism             Replay cùng seed +
                                                  commands cho cùng state

  NFR-03                  Reliability             Không âm gold, không
                                                  duplicate purchase,
                                                  không double-close
                                                  opportunity

  NFR-04                  Testability             Engine có unit/property
                                                  tests độc lập UI

  NFR-05                  Maintainability         Ruleset/data tách khỏi
                                                  components

  NFR-06                  Accessibility           Keyboard focus rõ,
                                                  contrast đủ, action có
                                                  label

  NFR-07                  Persistence             Khôi phục session gần
                                                  nhất nếu tab reload

  NFR-08                  Performance             UI mượt ở desktop;
                                                  animation không làm
                                                  chậm state transition

  NFR-09                  Observability           Có event log và debug
                                                  state snapshot

  NFR-10                  Security                Không lưu secret;
                                                  validate imported
                                                  scenario/preset
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 7. UX / UI Plan

### 7.1. Main screens

1.  **Home / Mode Select**
    -   Standard Mode là CTA chính.
    -   Recognition Mode hiển thị `Coming later` trong MVP.
    -   Hiển thị best result/recent sessions nếu đã có local data.
2.  **Scenario Setup**
    -   Panel cấu hình bên trái.
    -   Preview gameplay/scenario bên phải.
    -   Preset difficulty và custom configuration.
    -   Validation trực quan.
3.  **Standard Gameplay**
    -   Khu vực trung tâm: board và bench.
    -   Khu vực shop: 5 champion cards, roll, lock.
    -   Thanh economy: gold, level, XP, roll count.
    -   Timer và target progress luôn hiển thị.
    -   Feedback rõ cho purchase success/failure.
    -   Không để analytics che khuất shop.
4.  **Results**
    -   Objective outcome ở đầu.
    -   Opportunity funnel: total → purchased / missed / expired.
    -   Gold efficiency và timing.
    -   Champion breakdown.
    -   Event timeline để xem các quyết định quan trọng.
    -   Retry same seed / new seed.

### 7.2. Visual direction

-   Lấy cảm hứng từ cấu trúc và mật độ thông tin của TFT client, không
    sao chép logo/nhận diện thương hiệu hoặc asset nếu chưa có quyền sử
    dụng.
-   Champion card cần thể hiện portrait, cost, trait và trạng thái mua.
-   Animation chỉ là lớp trình bày; không điều khiển logic game.
-   Desktop-first, tránh layout quá nhỏ khiến người chơi khó thao tác.

### 7.3. Important interaction states

-   Shop slot: idle / target / selected / purchased / disabled.
-   Purchase: available / insufficient gold / bench full / invalid.
-   Session: ready / running / paused / completed.
-   Opportunity: open / blocked / purchased / missed / expired.

------------------------------------------------------------------------

## 8. Technical Architecture

### 8.1. Recommended stack

  -----------------------------------------------------------------------
  Layer                   Technology              Responsibility
  ----------------------- ----------------------- -----------------------
  Frontend                React + TypeScript +    SPA and UI
                          Vite                    

  Styling                 Tailwind CSS            Layout and styling

  UI primitives           shadcn/ui (selectively) Config, dialogs,
                                                  controls

  State                   Zustand                 UI/session state
                                                  integration

  Validation              Zod                     Scenario and imported
                                                  data validation

  Game engine             Pure TypeScript         Rules, shop, economy,
                                                  inventory, upgrades

  Persistence             IndexedDB (Dexie) or    Sessions, presets,
                          localStorage for small  event logs
                          MVP                     

  Charts                  Recharts or lightweight Results analytics
                          custom SVG              

  Testing                 Vitest + Testing        Unit, component, E2E
                          Library + Playwright    

  Lint / format           ESLint + Prettier       Code quality
  -----------------------------------------------------------------------

**MVP architecture:** không cần backend bắt buộc. Chạy local-first giúp
triển khai nhanh và giữ gameplay phản hồi tức thời. Backend chỉ nên thêm
khi cần account, cloud sync, leaderboard hoặc analytics cross-device.

### 8.2. Module boundaries

``` text
src/
├── app/
│   ├── routes/
│   ├── providers/
│   └── app.tsx
├── features/
│   ├── scenario-setup/
│   ├── standard-game/
│   │   ├── components/
│   │   ├── hooks/
│   │   └── store/
│   └── results/
├── domain/
│   ├── game/
│   │   ├── engine.ts
│   │   ├── commands.ts
│   │   ├── state.ts
│   │   ├── shop.ts
│   │   ├── economy.ts
│   │   ├── inventory.ts
│   │   ├── upgrades.ts
│   │   └── ruleset.ts
│   ├── opportunity/
│   │   ├── manager.ts
│   │   ├── classifier.ts
│   │   └── types.ts
│   └── analytics/
│       ├── projector.ts
│       ├── metrics.ts
│       └── report.ts
├── data/
│   ├── champions/
│   └── rulesets/
├── infrastructure/
│   ├── persistence/
│   └── random/
├── shared/
│   ├── components/
│   ├── hooks/
│   └── utils/
└── tests/
```

### 8.3. Domain model

``` ts
interface ScenarioConfig {
  durationMs: number;
  startingGold: number;
  goldCap?: number;
  startingLevel: number;
  targetChampionIds: string[];
  targetCopies: number;
  objective: ObjectiveType;
  maxRolls?: number;
  goldBudget?: number;
  rulesetId: string;
  seed: number;
}

interface GameState {
  status: "READY" | "RUNNING" | "PAUSED" | "COMPLETED" | "ABORTED";
  gold: number;
  level: number;
  xp: number;
  rollCount: number;
  shop: ShopSlot[];
  bench: UnitInstance[];
  board: UnitInstance[];
  elapsedMs: number;
}

interface UnitInstance {
  instanceId: string;
  championId: string;
  starLevel: 1 | 2 | 3;
  location: "BENCH" | "BOARD";
}
```

### 8.4. Engine API

``` ts
interface GameEngine {
  start(config: ScenarioConfig): GameState;
  dispatch(command: GameCommand): EngineResult;
  getState(): GameState;
  getEvents(): TrainingEvent[];
  exportReplay(): ReplayFile;
}

type GameCommand =
  | { type: "ROLL_SHOP" }
  | { type: "BUY_CHAMPION"; slotIndex: number }
  | { type: "SELL_UNIT"; instanceId: string }
  | { type: "MOVE_UNIT"; instanceId: string; destination: "BENCH" | "BOARD" }
  | { type: "LOCK_SHOP" }
  | { type: "UNLOCK_SHOP" }
  | { type: "BUY_XP" };
```

Engine methods phải trả về result có success/failure và reason code;
không để UI tự thay đổi gold hoặc inventory.

### 8.5. Randomness and replay

-   Dùng seeded PRNG, không dùng `Math.random()` trực tiếp trong domain
    engine.
-   Lưu seed, ruleset version, scenario config và command/event
    sequence.
-   Tách random source khỏi shop generator để test được.
-   Replay phải kiểm tra ruleset version; nếu ruleset khác version thì
    cảnh báo không tương thích.

------------------------------------------------------------------------

## 9. Data and Ruleset Strategy

### 9.1. Champion data

Tối thiểu mỗi champion cần: - `id` - `name` - `cost` - `traits` -
`portraitAsset` - `setId` - `isEnabled` - optional metadata phục vụ UI

### 9.2. Ruleset data

Ruleset cần chứa: - Roll cost. - Shop slot count. - Shop odds theo level
và cost. - Champion pool size theo champion/cost. - Purchase/sell
rules. - XP requirements. - Bench/board capacity. - Upgrade rules. -
Gold cap/economy rules nếu áp dụng.

### 9.3. Data source and licensing

-   Không giả định dữ liệu Set/patch hiện tại là cố định.
-   Tạo adapter/import pipeline để cập nhật champion data và odds.
-   Xác minh nguồn dữ liệu, điều khoản sử dụng và quyền sử dụng
    portrait/artwork trước khi public.
-   Có thể dùng placeholder artwork trong giai đoạn phát triển.
-   Không phụ thuộc API bên thứ ba trong core gameplay runtime.

------------------------------------------------------------------------

## 10. Testing Strategy

### 10.1. Unit tests --- Game Engine

-   Roll trừ đúng gold.
-   Không roll khi thiếu gold.
-   Shop có đúng số slot.
-   Shop odds tuân theo ruleset.
-   Purchase trừ đúng gold và đưa unit vào inventory.
-   Không mua được khi bench full.
-   Sell hoàn đúng giá.
-   Upgrade 3 × 1-star → 1 × 2-star.
-   Upgrade 3 × 2-star → 1 × 3-star.
-   Board capacity không vượt giới hạn.
-   Lock shop giữ nguyên shop theo ruleset.
-   Seeded generation cho kết quả lặp lại.

### 10.2. Unit tests --- Opportunity Manager

-   Target xuất hiện tạo opportunity.
-   Refresh khi target còn tạo `MISSED_REFRESH`.
-   Mua target đóng opportunity thành `PURCHASED`.
-   Mua champion khác không đóng target opportunity.
-   Timer kết thúc đóng opportunity thành `EXPIRED_TIMER`.
-   Blocked không bị tính Miss.
-   Blocked có thể reopen khi constraint được giải quyết.
-   Một opportunity không thể bị terminal transition hai lần.
-   Cùng champion ở nhiều slot xử lý đúng theo granularity đã chọn.

### 10.3. Analytics tests

-   Không double-count.
-   Mẫu số miss rate chính xác.
-   Delayed purchase không cộng vào Miss.
-   Blocked và expired không bị trộn với missed.
-   Median/average latency tính đúng.
-   Session không có opportunity không gây chia cho 0.

### 10.4. E2E tests

-   Setup scenario → start → roll → buy → finish → results.
-   Không đủ vàng → purchase disabled/failure.
-   Bench full → blocked state.
-   Timer hết khi target còn → expired.
-   Refresh browser → khôi phục session hoặc xử lý recovery đúng.
-   Retry same seed → tái hiện cùng shop sequence.

------------------------------------------------------------------------

## 11. Delivery Roadmap

### Phase 0 --- Product and Ruleset Definition

**Deliverables** - Chốt MVP ruleset. - Chốt opportunity granularity. -
Chốt objective definitions. - Wireframe các màn hình chính. -
Champion/ruleset data schema.

**Exit criteria** - Các rule có thể chuyển thành test case. - Không còn
ambiguity quan trọng về gold, shop, purchase và upgrade.

### Phase 1 --- Foundation and Game Engine

**Tasks** - Khởi tạo React/TypeScript/Vite. - Thiết lập lint, format,
test. - Implement domain types và ruleset loader. - Implement seeded
PRNG. - Implement game state, command handler và event log. - Unit test
engine.

**Deliverable:** engine chạy được bằng test hoặc debug harness, chưa cần
UI hoàn chỉnh.

### Phase 2 --- Standard Mode Gameplay

**Tasks** - Scenario setup. - Shop 5 slot. - Roll and purchase. - Gold
display. - Bench/board. - Sell and move units. - Upgrade system. - Timer
and session lifecycle. - Basic animations and interaction feedback.

**Deliverable:** một session Standard Mode có thể chơi từ đầu đến cuối.

### Phase 3 --- Opportunity Tracking and Analytics

**Tasks** - Opportunity manager. - Lifecycle transitions. - Miss
classifier. - Event projection. - Metrics calculation. - Results
dashboard. - Event timeline.

**Deliverable:** kết quả Miss và timing có thể giải thích, audit được từ
event log.

### Phase 4 --- Polish and Reliability

**Tasks** - Responsive layout. - Keyboard interaction. - Persistence and
recovery. - Replay same seed. - Performance profiling. - E2E regression
suite. - Error/empty states. - Visual consistency pass.

**Deliverable:** MVP đủ ổn định để người chơi sử dụng thường xuyên.

### Phase 5 --- Post-MVP

-   Recognition Mode: silhouette, grayscale, crop, blur và flash
    recognition.
-   Roll Recognition Mode: roll shop kết hợp nhiệm vụ nhận diện.
-   Per-champion mastery.
-   Session history and progress trends.
-   Account/cloud sync.
-   Custom ruleset editor.
-   Shareable challenge presets.
-   Optional leaderboard.

------------------------------------------------------------------------

## 12. MVP Acceptance Criteria

MVP được xem là hoàn thành khi:

1.  Người dùng tạo được scenario hợp lệ và bắt đầu Standard Mode.
2.  Shop tạo đúng 5 slot theo ruleset.
3.  Người dùng roll, mua, bán và di chuyển unit.
4.  Engine xử lý đúng upgrade 2-star/3-star.
5.  Gold, level, timer và objective được cập nhật nhất quán.
6.  Mỗi target appearance được tracking theo granularity đã chọn.
7.  Refresh khi target còn tạo đúng Miss event.
8.  Purchase thành công, blocked và expired được phân loại riêng.
9.  Results dashboard hiển thị outcome, miss, timing và gold efficiency.
10. Metrics có unit tests và không double-count.
11. Session có seed và có thể replay ở mức command sequence.
12. Core game logic không phụ thuộc React component.

------------------------------------------------------------------------

## 13. Risks and Mitigations

  ------------------------------------------------------------------------
  Risk                    Impact                  Mitigation
  ----------------------- ----------------------- ------------------------
  Rules TFT thay đổi theo Simulation sai lệch     Version hóa ruleset và
  Set/patch                                       data

  Champion pool/odds      Kết quả luyện tập thiếu Xác minh nguồn, test
  không chính xác         tin cậy                 phân phối thống kê

  Giao diện đẹp nhưng     Người dùng mất niềm tin Engine-first, domain
  engine sai                                      tests trước polish

  Đánh giá sai Miss       Analytics gây hiểu nhầm Chỉ dùng observable
                                                  events; phân biệt
                                                  missed/blocked/expired

  UI animation làm state  Race condition          Commit state trước,
  lệch                                            animation sau

  Asset bản quyền         Rủi ro khi public       Dùng asset có quyền hoặc
                                                  placeholder

  Scope creep             Trễ MVP                 Giữ Recognition Mode
                                                  ngoài MVP

  Randomness khó debug    Không tái hiện lỗi      Seeded PRNG và replay
  ------------------------------------------------------------------------

------------------------------------------------------------------------

## 14. Open Decisions

Các quyết định cần chốt trước hoặc trong implementation:

1.  **Ruleset target:** mô phỏng Set/patch cụ thể hay ruleset training
    độc lập?
2.  **Opportunity granularity:** per slot hay per champion per shop?
    Khuyến nghị lưu per slot và aggregate khi phân tích.
3.  **Wrong purchase policy:** chỉ ghi event hay tính vào một behavioral
    score riêng?
4.  **Expired policy:** báo riêng hay đưa vào một chỉ số "unresolved
    opportunity"? Khuyến nghị báo riêng.
5.  **Pause policy:** cho phép pause hay không? Nếu có, timer và
    opportunity lifecycle phải dừng nhất quán.
6.  **Persistence:** chỉ local hay cần account/cloud ngay từ đầu? Khuyến
    nghị local-first.
7.  **Board scope:** chỉ cần quản lý unit/upgrade hay cần mô phỏng
    trait/synergy? Khuyến nghị chỉ unit/upgrade trong MVP.
8.  **Asset strategy:** dùng placeholder trước hay tích hợp asset đã
    được xác minh quyền sử dụng?

------------------------------------------------------------------------

## 15. Recommended Implementation Order

Thứ tự triển khai đề xuất:

1.  Chốt `Ruleset` và `ScenarioConfig`.
2.  Viết `GameState`, `GameCommand`, `TrainingEvent`.
3.  Xây seeded PRNG và shop generator.
4.  Xây economy + purchase/sell + inventory.
5.  Xây upgrade system.
6.  Viết unit tests cho toàn bộ engine.
7.  Xây Standard Mode UI.
8.  Tích hợp timer và persistence.
9.  Xây Opportunity Manager và classifier.
10. Xây analytics projector và metrics tests.
11. Xây Results Dashboard.
12. Chạy E2E, polish UI và kiểm tra replay.

**Nguyên tắc quan trọng:** không xây dashboard trước khi event model và
định nghĩa metric ổn định. Không xây animation trước khi state
transition của game engine đúng.

------------------------------------------------------------------------

## 16. First Sprint Backlog

Sprint đầu tiên nên giới hạn vào nền tảng và vertical slice nhỏ:

  Priority   Task                                 Output
  ---------- ------------------------------------ ------------------------------------------
  P0         Scaffold React + TypeScript + Vite   App chạy local
  P0         Define domain types                  Types cho scenario/state/commands/events
  P0         Define ruleset schema                Một ruleset mẫu có version
  P0         Implement seeded PRNG                Random generator deterministic
  P0         Implement shop generator             Sinh 5 slot theo pool/odds
  P0         Implement roll command               Trừ gold và tạo shop
  P0         Unit tests                           Test roll, gold, seed
  P1         Minimal shop UI                      Render 5 slot và nút roll
  P1         Scenario setup đơn giản              Chọn gold, level, target, duration
  P1         Event log panel dev-only             Quan sát event khi test

**Sprint 1 demo:** cấu hình scenario → bắt đầu → roll shop nhiều lần →
mua một target → xem state và event log thay đổi đúng.

------------------------------------------------------------------------

## 17. Definition of Done

Một task chỉ được xem là Done khi: - Logic nằm đúng module/domain
boundary. - Có validation và error reason rõ ràng. - Có unit test cho
logic mới hoặc thay đổi. - Không phá deterministic replay. - UI có
loading/disabled/error states cần thiết. - Không có dữ liệu ruleset
hard-code rải rác trong components. - Metrics/event không bị
double-count. - Code được lint/type-check và test pass. - Các quyết định
hoặc giới hạn còn lại được ghi vào tài liệu.


---

# 18. Detailed TFT-like Interface Functional Specification

Phần này đặc tả hành vi của từng khu vực giao diện trong **Standard Mode**. Mục tiêu không chỉ là dựng giao diện có hình thức giống TFT mà còn mô phỏng các tín hiệu trực quan và quy tắc tương tác mà người chơi thường dựa vào khi roll shop.

> **Nguyên tắc:** UI không tự suy luận luật game. UI nhận `GameState` và `DerivedUIState` từ domain layer, sau đó hiển thị trạng thái. Các dấu hiệu như viền sáng, số sao dự kiến, giá mua, trạng thái không đủ vàng phải được tính từ state hiện tại.

## 18.1. Gameplay Screen — Layout tổng thể

Màn hình gameplay desktop được chia thành các vùng:

```text
┌────────────────────────────────────────────────────────────────────┐
│ TOP BAR: Round / Timer / Level / XP / Gold / Settings              │
├────────────────────────────────────────────────────────────────────┤
│                                                                    │
│                         BOARD AREA                                 │
│                Unit trên bàn + ô vị trí                            │
│                                                                    │
├────────────────────────────────────────────────────────────────────┤
│ BENCH AREA: các unit đang chờ                                       │
├────────────────────────────────────────────────────────────────────┤
│ SHOP: [Champion 1] [Champion 2] [Champion 3] [Champion 4] [Champ 5]│
│        Refresh       Lock / Unlock       XP / Buy XP               │
├────────────────────────────────────────────────────────────────────┤
│ BOTTOM STATUS: target progress / roll count / gold spent           │
└────────────────────────────────────────────────────────────────────┘
```

Các vùng phải được bố trí sao cho shop là vùng tương tác chính, board và bench đủ lớn để người chơi nhận biết unit, còn timer và economy luôn nhìn thấy được.

### 18.1.1. Top bar

| Thành phần | Hành vi |
|---|---|
| Timer | Đếm ngược thời gian round; đổi trạng thái cảnh báo khi gần hết giờ |
| Level | Hiển thị level hiện tại |
| XP bar | Hiển thị XP hiện tại / XP cần để lên level |
| Gold | Hiển thị vàng hiện tại; cập nhật ngay sau roll/mua/bán/mua XP |
| Roll count | Tổng số lần roll trong session |
| Pause | Chỉ xuất hiện nếu scenario cho phép pause |
| Settings | Mở cài đặt âm thanh, animation, phím tắt và thoát session |

**Timer states**
- Bình thường: còn nhiều thời gian.
- Warning: dưới ngưỡng cấu hình, ví dụ 10 giây.
- Critical: dưới ngưỡng cấu hình, ví dụ 5 giây.
- Completed: khóa gameplay action và chuyển sang kết quả.

Không dùng màu sắc làm tín hiệu duy nhất; cần có số giây hoặc icon/text hỗ trợ.

## 18.2. Champion Shop — Khu vực quan trọng nhất

Shop có 5 slot. Mỗi slot là một champion card có các thành phần:

1. Portrait/avatar của champion.
2. Tên champion.
3. Cost (1–5 vàng hoặc theo ruleset).
4. Trait icons/tên tộc hệ.
5. Viền hoặc nền thể hiện cost tier.
6. Trạng thái mua được / không mua được.
7. Chỉ báo nâng cấp dự kiến (upgrade preview).
8. Tooltip chi tiết khi hover/focus.

### 18.2.1. Upgrade preview — Hiển thị số sao dự kiến

Đây là chức năng bắt buộc của shop.

Khi một champion xuất hiện trong shop, hệ thống đếm số bản sao champion đó mà người chơi đang sở hữu trên **bench + board**, sau đó dự đoán trạng thái nếu mua thêm một bản sao.

Ví dụ với hệ thống ghép 3 bản sao:

| Hiện đang sở hữu | Mua thêm | Kết quả dự kiến |
|---:|---:|---|
| 0 bản 1★ | 1 bản 1★ | 1★ |
| 1 bản 1★ | 1 bản 1★ | 2 bản 1★, chưa nâng cấp |
| 2 bản 1★ | 1 bản 1★ | Ghép thành 1 unit 2★ |
| 1 bản 2★ | 1 bản 1★ | 1 bản 2★ + 1 bản 1★ |
| 1 bản 2★ + 1 bản 1★ | 1 bản 1★ | Đủ 3 bản 1★ tương đương để nâng cấp thành 2★ |
| 2 bản 2★ | 1 bản 1★ | Đủ điều kiện ghép thành 3★ sau khi có tổng cộng 9 bản 1★ tương đương |

**Quy tắc hiển thị đề xuất**
- Nếu mua champion sẽ kích hoạt upgrade ngay: hiển thị `2★` hoặc `3★` preview nổi bật trên card.
- Nếu chưa kích hoạt upgrade nhưng tiến gần đến mốc: hiển thị tiến độ, ví dụ `2/3` hoặc `5/9`.
- Nếu mua không làm thay đổi mốc nâng cấp: không hiển thị badge gây nhiễu.
- Nếu bench đầy và không thể mua: preview vẫn có thể hiển thị nhưng card phải đánh dấu trạng thái không thể mua, kèm lý do.
- Nếu thiếu vàng: card bị dim/disabled và hiển thị thiếu bao nhiêu vàng.
- Khi hover/focus: tooltip giải thích cụ thể, ví dụ `Mua thêm sẽ nâng Ahri lên 2★`.

**Important implementation detail:** không tự tính preview bằng logic riêng trong React component. Domain helper cần trả về dữ liệu dẫn xuất:

```ts
interface ShopUpgradePreview {
  championId: string;
  ownedCopies: number;
  copiesAfterPurchase: number;
  currentStarLevel?: 1 | 2 | 3;
  resultingStarLevel?: 1 | 2 | 3;
  willUpgrade: boolean;
  upgradeTarget?: 2 | 3;
  progressLabel?: string; // e.g. "2/3" or "8/9"
  canPurchase: boolean;
  blockedReason?: "INSUFFICIENT_GOLD" | "BENCH_FULL" | "SHOP_SLOT_ALREADY_PURCHASED";
}
```

Hàm tính preview phải tuân theo upgrade ruleset. Với rule chuẩn 3 unit cùng cấp ghép lên cấp tiếp theo, có thể quy đổi số bản 1★ tương đương:
- 1★ = 1 copy.
- 2★ = 3 copies.
- 3★ = 9 copies.

Tuy nhiên khi mô phỏng unit instance thật, engine vẫn phải xử lý việc consume/merge các unit cụ thể; con số quy đổi chỉ dùng cho preview và progress display.

### 18.2.2. Shop card states

| State | Visual behavior | Interaction |
|---|---|---|
| `AVAILABLE` | Card bình thường, cost rõ | Click để mua |
| `TARGET` | Accent/border riêng cho target luyện tập | Có thể mua như bình thường |
| `UPGRADE_READY` | Hiển thị badge `2★`/`3★` dự kiến | Click mua sẽ thực hiện purchase + upgrade |
| `PROGRESS` | Hiển thị `x/3` hoặc `x/9` | Click mua nếu đủ điều kiện |
| `INSUFFICIENT_GOLD` | Dim card, giá vẫn nhìn thấy | Không mua được; tooltip lý do |
| `BENCH_FULL` | Hiển thị icon cảnh báo | Không mua được nếu không có vị trí hợp lệ |
| `PURCHASED` | Card mờ/đánh dấu đã mua | Không thể mua lại slot |
| `LOCKED_SHOP` | Có lock indicator ở cấp shop | Shop giữ nguyên qua phase/roll theo ruleset |
| `DISABLED` | Card không tương tác | Tooltip nêu lý do |

### 18.2.3. Click, hover and keyboard behavior

- Click card: gửi `BUY_CHAMPION(slotIndex)` tới engine.
- Hover: mở tooltip có tên, cost, traits, owned copies, upgrade preview và purchase restriction.
- Focus bằng keyboard: tooltip phải hoạt động tương đương hover.
- Enter/Space: mua card đang focus nếu available.
- Click nhiều lần liên tiếp: không được tạo duplicate purchase; command phải có guard/idempotency phù hợp.
- Purchase animation chỉ chạy sau khi engine xác nhận thành công.

### 18.2.4. Shop refresh button

- Hiển thị cost roll (mặc định có thể là 2 vàng, nhưng lấy từ ruleset).
- Hiển thị disabled nếu không đủ vàng hoặc đã đạt max rolls.
- Khi click: engine trừ gold, tạo shop mới, tăng roll count và phát event.
- Nếu shop cũ còn target chưa mua, Opportunity Manager đóng opportunity tương ứng thành `MISSED_REFRESH`.
- Nếu shop đang lock, hành vi refresh phải theo ruleset; UI cần giải thích rõ.
- Có thể hỗ trợ phím tắt `D` nếu cấu hình bật.

### 18.2.5. Lock shop

- Toggle lock/unlock.
- Locked state có icon khóa và label rõ.
- Không tự động thay shop khi chuyển round/phase nếu ruleset quy định giữ shop.
- Lock không được làm thay đổi opportunity status.
- Hỗ trợ phím tắt `E` nếu bật.

### 18.2.6. Shop odds information

Một panel hoặc tooltip có thể cho phép xem tỷ lệ ra champion theo cost ở level hiện tại.

Ví dụ:

| Cost tier | Odds |
|---|---:|
| 1-cost | 15% |
| 2-cost | 20% |
| 3-cost | 30% |
| 4-cost | 30% |
| 5-cost | 5% |

Đây chỉ là ví dụ minh họa; số liệu thật phải đến từ ruleset được chọn. Nên hiển thị:
- Level hiện tại.
- Odds theo cost.
- Pool còn lại (nếu engine mô phỏng shared champion pool).
- Cảnh báo nếu data/ruleset chỉ là training approximation.

## 18.3. Bench — Khu vực unit dự bị

Mỗi bench slot hiển thị:
- Champion portrait.
- Tên hoặc tooltip tên.
- Star level.
- Trait/cost metadata khi hover.
- Selected state.
- Drag handle hoặc affordance kéo thả.

Hành vi:
- Click chọn unit.
- Drag unit sang board nếu board còn capacity.
- Drag unit sang bench slot khác để đổi vị trí.
- Bán unit bằng nút sell hoặc kéo vào vùng sell nếu UX hỗ trợ.
- Nếu bench đầy, purchase card trong shop phải phản ánh `BENCH_FULL`, trừ khi engine có rule xử lý merge trực tiếp hoặc chỗ chứa hợp lệ khác.

**Upgrade presentation**
- Khi ba bản sao ghép thành 2★, UI gom/loại bỏ các unit instance được consume và hiển thị một unit 2★.
- Khi lên 3★, hiển thị hiệu ứng nâng cấp nổi bật nhưng ngắn.
- Không để animation làm chậm khả năng tiếp tục thao tác.

## 18.4. Board — Khu vực unit đang triển khai

- Render grid/hex board theo layout đã chọn.
- Hiển thị unit trên từng ô.
- Hiển thị level cap hoặc số unit tối đa được deploy.
- Cho phép kéo unit từ bench lên board và ngược lại.
- Không cho đặt hai unit vào cùng một cell.
- Không cho vượt board capacity.
- Nếu MVP chưa mô phỏng combat, board chỉ là nơi quản lý vị trí và capacity; phải ghi rõ đây không phải combat simulator.

**Board feedback**
- Ô hợp lệ khi kéo unit vào được highlight.
- Ô không hợp lệ hiển thị trạng thái invalid.
- Unit được chọn có outline.
- Khi unit upgrade, giữ vị trí hợp lý theo deterministic placement policy.

## 18.5. Unit Detail Tooltip / Panel

Khi hover hoặc click unit trên bench/board:
- Champion name.
- Star level.
- Cost.
- Traits.
- Copies/progress liên quan đến upgrade.
- Sell value.
- Vị trí hiện tại.
- Các action khả dụng: move, sell, deselect.

Tooltip không được che toàn bộ shop hoặc vùng thao tác chính. Trên touch device, dùng tap để mở panel và tap ngoài để đóng.

## 18.6. Economy and XP Controls

### Gold
- Luôn hiển thị số vàng hiện tại.
- Mỗi action tiêu/nhận vàng phải có feedback.
- Không cho gold âm.
- Nếu có gold cap, hiển thị rõ khi đạt cap.

### Buy XP
- Hiển thị XP hiện tại và XP còn thiếu để lên level.
- Nút Buy XP hiển thị giá theo ruleset.
- Nếu không đủ gold, disabled kèm lý do.
- Khi mua XP, cập nhật level/XP và shop odds.
- Nếu level tăng, UI cập nhật ngay odds preview và board capacity.

### Level-up feedback
- Hiển thị level mới.
- Hiển thị board capacity mới nếu có thay đổi.
- Có thể hiển thị toast ngắn, không che shop.
- Không tự động roll lại shop trừ khi ruleset quy định.

## 18.7. Target Objective HUD

Một HUD nhỏ, cố định gần shop hoặc top bar:
- Target champion portrait/name.
- Số copies cần đạt.
- Số copies đã sở hữu.
- Progress bar.
- Objective status: in progress / completed.
- Nếu có nhiều target, hiển thị từng target và tổng tiến độ.

Ví dụ:
`Jinx 6/9 copies — mục tiêu 3★`

Khi target được mua:
- Progress cập nhật từ committed state.
- Nếu đạt mục tiêu, hiển thị completion feedback.
- Nếu scenario yêu cầu nhiều target, chỉ đánh dấu hoàn thành khi tất cả điều kiện được thỏa mãn.

## 18.8. Interaction Feedback and Error States

Mọi action phải có phản hồi dễ hiểu.

| Action | Success feedback | Failure feedback |
|---|---|---|
| Roll | Shop mới + gold giảm + roll count tăng | Không đủ vàng / max rolls |
| Buy champion | Gold giảm, unit vào inventory, upgrade nếu đủ | Bench full / insufficient gold / slot đã mua |
| Sell unit | Unit biến mất, gold tăng | Unit không tồn tại / action invalid |
| Move unit | Unit đổi vị trí | Board full / destination invalid |
| Buy XP | XP tăng, có thể level up | Không đủ gold / max level |
| Lock shop | Lock icon bật | Action không hợp lệ theo session state |
| Pause | Timer dừng | Pause disabled trong scenario |

Error message nên ngắn, cụ thể và không chỉ dựa vào màu.

## 18.9. Keyboard Shortcuts

Có thể cấu hình trong Settings; mặc định đề xuất:

| Key | Action |
|---|---|
| `D` | Refresh shop |
| `E` | Lock / unlock shop |
| `F` | Buy XP |
| `1`–`5` | Mua champion ở slot tương ứng khi hợp lệ |
| `Esc` | Deselect / đóng tooltip / đóng modal |
| `Space` | Pause/resume nếu scenario cho phép |

Phím tắt không được kích hoạt khi người dùng đang nhập liệu trong input/textarea. Cần có bảng shortcut trong Settings và hỗ trợ tắt.

## 18.10. Results UI — Chi tiết phân tích sau round

Results screen cần có các khu vực:

1. **Outcome summary:** hoàn thành mục tiêu hay chưa, target copies, gold còn lại.
2. **Shop performance:** tổng rolls, target appearances, purchased, missed, expired.
3. **Timing:** median/average shop response latency, time-to-purchase.
4. **Economy:** gold spent, gold per target copy, rolls per minute.
5. **Champion breakdown:** từng target có bao nhiêu opportunity, mua bao nhiêu, miss bao nhiêu.
6. **Timeline:** danh sách event theo thời gian, có thể lọc `SHOP_GENERATED`, `SHOP_REFRESHED`, `CHAMPION_PURCHASED`, `OPPORTUNITY_MISSED`.
7. **Replay:** chạy lại cùng seed hoặc tạo scenario mới.

Khi người dùng chọn một Miss trong timeline, hiển thị:
- Roll ID.
- Slot index.
- Champion target.
- Thời điểm shop xuất hiện.
- Thời điểm refresh làm opportunity bị miss.
- Gold trước/sau refresh.
- Có đủ điều kiện mua tại thời điểm đó hay không.

Không hiển thị kết luận như “người chơi không nhìn thấy tướng” vì hệ thống không có eye-tracking hoặc tín hiệu xác nhận nhận diện.

## 18.11. UI Derived State Contract

UI cần nhận dữ liệu đã được tính từ domain/application layer, tránh tự tính luật ở component.

```ts
interface ShopCardViewModel {
  slotIndex: number;
  championId: string;
  name: string;
  cost: number;
  traits: string[];
  isTarget: boolean;
  isPurchased: boolean;
  canPurchase: boolean;
  blockedReason?: string;
  upgradePreview?: {
    ownedCopies: number;
    progressLabel?: string;
    willUpgrade: boolean;
    resultingStarLevel?: 1 | 2 | 3;
    message?: string;
  };
}

interface GameplayViewModel {
  timerRemainingMs: number;
  gold: number;
  level: number;
  xp: number;
  xpToNextLevel: number;
  rollCount: number;
  shopLocked: boolean;
  shopCards: ShopCardViewModel[];
  targetProgress: Array<{
    championId: string;
    ownedCopies: number;
    requiredCopies: number;
    completed: boolean;
  }>;
  benchCapacity: number;
  boardCapacity: number;
}
```

Component chỉ render ViewModel và dispatch command. `ShopCardViewModel` phải được tạo lại sau mỗi committed state change.

## 18.12. UI Acceptance Criteria

- Shop luôn hiển thị đúng 5 slot.
- Card hiển thị đủ portrait, name, cost và traits.
- Card target có dấu hiệu nhận biết riêng nhưng không che cost hoặc upgrade preview.
- Khi mua thêm một champion đủ điều kiện nâng cấp, shop preview hiển thị đúng cấp sao dự kiến.
- Khi không đủ vàng, card thể hiện rõ không thể mua và lý do.
- Khi bench đầy, card thể hiện rõ trạng thái bị chặn.
- Mua thành công phải cập nhật gold, bench/board, star level và target progress nhất quán.
- Refresh shop khi còn target chưa mua phải ghi nhận Miss theo định nghĩa ở Section 4.
- Tooltip hoạt động bằng cả mouse hover và keyboard focus.
- Phím tắt không chạy khi người dùng đang nhập trong form.
- Animation không được làm thay đổi thứ tự hoặc kết quả domain events.
- Có test cho upgrade preview ở các mốc 0, 1, 2, 3, 5, 8 và 9 bản sao tương đương.

---

## 19. Additional UI Implementation Tasks

| Priority | Task | Description |
|---|---|---|
| P0 | Shop card component | Portrait, name, cost, traits, target state |
| P0 | Upgrade preview selector | Tính số sao dự kiến khi mua |
| P0 | Purchase availability state | Thiếu vàng, bench đầy, slot đã mua |
| P0 | Bench component | Slot, selection, move, sell |
| P0 | Board component | Grid, capacity, drag/drop |
| P0 | Gold and XP HUD | Hiển thị và cập nhật economy |
| P0 | Timer HUD | Countdown và cảnh báo |
| P0 | Target progress HUD | Copies acquired / required |
| P1 | Champion tooltip | Traits, cost, star, sell value |
| P1 | Lock shop control | Locked/unlocked state |
| P1 | Shop odds panel | Odds theo level/cost |
| P1 | Keyboard shortcuts | D/E/F và slot shortcuts |
| P1 | Results timeline | Truy vết Miss và purchase |
| P2 | Advanced animations | Upgrade, purchase, level-up effects |
| P2 | UI customization | Scale, sound, animation toggles |
