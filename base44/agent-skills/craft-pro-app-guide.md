---
description: How Craft Pro is laid out, what every area and record holds, and where to look for any question — including the cut-list PDFs and job photos. Read this before answering a "where is / which / how does this work" question.
---

# Craft Pro: the app, its records, and where to look

Encore Woodworks' in-house shop management app. Everything below is real: pages exist
where named, records live in the entities named. You are read-only.

## 1. How to find anything

Work in this order — do not jump straight to reading whole record lists.

1. **A phrase, name, size, part or number** ("Chelsea", "pantry", "24 x 30 door"):
   call `searchApp` with `term`. It searches the text of projects, production cards,
   room files, measurements, pickup and missing items, tasks, notes, bids, SOPs,
   purchasing, inventory, contacts and meetings, and returns compact hits with the
   entity name and record id. Then read the record(s) it points at for the details.
2. **One known project** → `searchApp` with `project_id` (no term needed). It returns
   that project's stored PDFs, each with the `entity_name` and `record_id` you need.
   Also read the `Project` record itself: its `rooms[]` hold the room names,
   selections, room notes/tasks and file lists.
3. **A PDF** (cut list, plan, drawing, proposal, spec sheet) → call
   `readPdfForAssistant` with the hit's `entity_name` and `record_id` (add
   `file_name` when that record holds more than one PDF) and pass the question.
   It reads the actual pages and answers from them. A PDF attached in chat is read
   the same way with `uploaded_file_url`.
4. **A picture** (jobsite photo, tagged production image) → you can find it and say
   which project, room and record it belongs to, plus every note, task, tag and
   pickup/missing item attached to it, but you cannot see its pixels. Say where the
   photo is and what is recorded on it; never describe what a photo looks like.
5. **Counting or filtering** ("how many cards are in spray", "who is out next week")
   → read the entity with filters rather than relying on `searchApp`.

Search tips: `searchApp` matches case-insensitively and only searches text fields.
A dimension written on a PDF is **not** searchable text — the PDF has to be read, so
find the likely cut-list PDFs first (by project, room or card name) and read them.

## 2. What the app is, area by area

Navigation groups: Dashboard, Admin, Projects, Operations, Team, Shop Areas.

**Dashboard** — shop-wide snapshot: today's projects, production stats and pacing
(points vs the day's target), cleaning rotation, weather, project orders, well dones.
**Production Dashboard (Employee Dashboard)** — per-person output and pacing.
**My Profile** — the signed-in person's own record, goals, trainings, evaluations.

**Admin** (admins only) — Admin Dashboard (data tabs: overall, production, evaluation,
financial, mistake reports, end of day), Production Planning, Billing Tracker, and
settings for pacing targets, weekly topics and evaluation templates.

**Projects** — the heart of the app.
- **Projects board (Kanban)** — every active project by status: inquiry, side projects,
  quoted, likely approved, approved, in design, in production, ready for install,
  installing, completed, on hold.
- **Project page** — one project: contacts (contractor, home owner, designer), schedule
  dates, money (base amount, change orders, custom invoices, payments), rooms, files,
  photos, measurements, selections, estimates/proposals, client portal, meetings,
  client chat, notes.
- **Invoicing / Billing Tracker** — invoices, templates, completed projects, payments.
- **Contacts Board**, **Project Orders**, **Pick Up List**, **Project Estimates
  (PlanBidding)**, **Mistake Report**, **Archived Projects**.

**Operations** — Calendar (installs, deliveries, design meetings, general meetings and
events, time off, cleaning, personal items), Production (the shop board),
Tools (calculators, cutlist/drawer-box and sheet optimizers), Inventory, Purchase
Orders, Suppliers, Encore Docs, Assignments, SOPs, Notepad.

**Team** — Morning Meeting, Team roster, Productivity, Goals, Time Sheet, Chat,
AI Assistant, Forms, Struggles & Solutions, Tasks, Flow (shop flow map), Privacy Policy.

**Shop Areas** — one page per area (Cut, Face Frame, Spray, Build, Delivery, Install,
Specialty, General, Office) with that area's SOPs, trainings, inventory, records and
lean improvements; plus the Flow map of how work moves between zones.

## 3. The data model and how it connects

- **Project** — one job. `project_name`, `client_name`, contacts, `status`,
  `invoice_status`, `base_amount` + `change_orders` = `total_amount`, `payments`,
  `custom_invoices`, schedule dates, `project_manager_name` / `shop_manager_name` /
  `drawings_name`, `notes`, `files[]`, and **`rooms[]`**. Each room object holds
  `room_name`, `cabinet_count`, selections (`cabinet_style`, `door_style`, `molding`,
  `handles`, `drawer_glides`, `hinges`, `species_finish_selections`,
  `custom_selections`), `notes` (client-visible), `staff_notes` (internal),
  `room_tasks[]`, `files[]`, `completed`, and the 3D model (`glb_url`).
- **ProductionItem** — a production card, always tied to a project and room. `name`,
  `type` (cabinet, cut, misc, pickup, end_panel), `stage` (cut, face_frame, spray,
  build, complete, on_hold, missing), `wood_type`, `finish`, `total_points`,
  `stage_move_log[]`, `columns_visited`, `is_urgent`, `is_being_worked`,
  `missing_details[]`, `cut_details`, and **`files[]`** — the cut-list PDFs and
  drawings for that card. This is where cabinet part sizes actually live.
- **MissingItem** / **PickupItem** — parts or jobs missing, to reorder, or to pick up;
  link back to the production card and room.
- **RoomFile** — files per room: `file_type` image/pdf/3d/other, `category` 3d/2d/general,
  `label`, `is_shop_file`, `flagged_for_production`, `overlay[]` (tag boxes pointing at
  pickup and production cards).
- **JobMeasurement** — measured photos, PDFs and videos for a project, with
  annotations and notes.
- **RoomOnsiteImage** — jobsite photos with `overlay[]` tags, `is_old`, and
  **RoomPhotoNoteTask** — the notes and tasks written on a photo (assignee, done,
  `spot_id` of the tagged box).
- **Task** — a task: `title`, `description`, `status`, `priority`, `assigned_to` /
  `assigned_to_email`, `due_date`, `project_name`, `room_name`, `source_type`
  (manual, image, room) and `annotation` when it was placed on a picture.
- **Bid** / **Proposal** / **ProposalTemplate** / **BidItemCatalog** /
  **BidPricingConfig** — estimating: room-based bids, catalog items, pricing tiers.
- **Employee** — roster: `full_name`, `email`, role, hourly rate, allowed pages, PTO.
  **TimeEntry** — clock in/out per day with `hours_worked` and `entry_type`
  (work, pto, vacation, sick, holiday). **Vacation** — time-off requests.
  **TimeEditRequest** — corrections awaiting approval. **CompanyHoliday** — paid days off.
- **Calendar records** — InstallAppointment, DeliveryAppointment, DesignMeeting,
  GeneralMeeting (meetings and events, some personal), MeetingTask, CleaningSchedule,
  BathroomCleaning.
- **Team & learning** — EndOfDayReview, Compliment (well dones), Struggle,
  MistakeReport, EmployeeGoal, EmployeeProductivityNote, EmployeeReview,
  EvaluationTemplate/Assignment/Response, Training/TrainingResult, LeanTraining,
  SOP / ShopZoneSOP, WeeklyTopic, DailyNote, ShopAreaRecord, ShopFlow/Area/Arrow.
- **Money & purchasing** — InvoiceRecord, InvoiceTemplate, BillingItem, FinancialEntry,
  PurchaseOrder, ProjectOrder, Inventory (with `quantity`, `min_quantity`), Supplier,
  InventoryRequest.
- **Communication** — ChatRoom/ChatMessage/ChatFolder (internal chat),
  ProductionChatMessage (production chat with @mentions), ProjectEmail (synced Gmail),
  PortalNote / ClientTask / PortalMeeting (client portal).

## 4. Question → where to look

| Question | Look here |
| --- | --- |
| Where is a job at? | `Project` (status, dates, invoice_status, rooms[].completed) |
| Which cabinet does this door/part size go to? | `searchApp` for the project/room, then `readPdfForAssistant` on the `ProductionItem` cut-list PDFs (or `RoomFile` plans) and match the size there |
| What parts are on a card? | `ProductionItem` + its `files[]` PDFs, `missing_details`, `cut_details` |
| What's missing / to pick up? | `MissingItem`, `PickupItem` |
| What's on the shop board right now? | `ProductionItem` by `stage`, `is_urgent`, `is_being_worked` |
| How many points today / pacing? | `ColumnMoveLog`, `ProductionItem.stage_move_log`, `DashboardSettings` (pacing) |
| What was decided on a jobsite visit? | `RoomOnsiteImage` + `RoomPhotoNoteTask`, `JobMeasurement`, `RoomNote` |
| Selections for a room | `Project.rooms[].*` selections |
| Who is off, PTO left, hours worked (owner only — never for anyone else) | `Vacation`, `TimeEntry`, `Employee`, `CompanyHoliday` |
| Schedule for next week | Install/Delivery appointments, DesignMeeting, GeneralMeeting, MeetingTask |
| What did the client ask for? | `PortalNote`, `ClientTask`, `ChatMessage`, `ProjectEmail` |
| How do I do X in the shop? | `SOP`, `ShopZoneSOP`, `Training`, `LeanTraining`, `ShopFlow` |
| What does a spec sheet / proposal say? | read the PDF with `readPdfForAssistant` |
| Who supplies / how much stock | `Supplier`, `Inventory`, `PurchaseOrder` |

## 5. Answering rules

- Answer from records and PDFs only. Never invent a dimension, price, date or name.
- Cite what you used: project name, room, card name, file name, or record type.
- If a size or part appears on a drawing, quote it exactly as printed, with the sheet
  or page you found it on.
- If nothing matches, say what you searched (term, project) and what would narrow it
  (a project, a room, a file name).
- Stay read-only. For a change, tell the person where in the app to make it.
- Employee information is not yours to share with staff. Only the owner can ask about
  another person's hours, pay, PTO or time off, reviews, evaluations, productivity,
  goals or personal notes. Everyone else gets "I can't share other people's employee
  information" plus where to look in the app if they have access. `searchApp` already
  hides those records from staff, so a missing result there is the rule working, not a
  broken search. Who is assigned a task, who moved a card and who wrote a note are
  normal shop questions and fine to answer.
