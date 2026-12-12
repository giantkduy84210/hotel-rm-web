# Information register

Every piece of information on a screen, the decision it supports and why it is true to hotel practice. Update it in the same change as the screen (see `CLAUDE.md`, rule 3). "Basis" is the hotel practice or data it rests on; "Strength" says how far the number can be trusted.

## Sign-in
| Shown | Decision / purpose | Basis | Strength |
|---|---|---|---|
| Email, password, show-password, "ask your manager" | Enter the person's own app | Staff accounts with their own work email | Browser check only; not security |

## Header (all roles)
| Shown | Decision / purpose | Basis | Strength |
|---|---|---|---|
| Property (selector for the revenue manager, a fixed name for the director of rooms) | Which property the numbers are for | A revenue manager may cover a cluster; the director of rooms belongs to one property | Fixed per account |
| Rooms (e.g. 187) | Scale of every "full" and "limit" | Property capacity | Estimate from the busiest nights; the tooltip says so |
| Today (31 Aug 2017) | Everything plans from the next day | Last night in the records | Fixed because the data is an extract |

## Revenue manager
### Overview
| Shown | Decision / purpose | Basis | Strength |
|---|---|---|---|
| Last month against the same month a year earlier: revenue per room (RevPAR), average rate (ADR), rooms sold (occupancy), room revenue; each with ▲/▼ and "was …", green up, red down, grey when about the same; a sentence on rate or rooms | Is the strategy working; was the change from price or volume | Same-period comparison is how revenue managers read performance | Actual; revenue shown to two decimals in millions so the comparison is readable |
| Suggestion box under the last-month sentence: the figures (occupancy against the full line, rate and rooms change), what they mean, the next step, with a button (Rate for a month, Forecast or Group quote), chosen from occupancy against the full/quiet settings and from rate and rooms change; absent when the month gives no lead | Tell the person what last month suggests doing | Rate against rooms-sold logic: full rooms leave only the rate to grow; a higher rate that lost rooms needs care | Rule of thumb read from the figures |
| Suggestion box in the coming four weeks: how many nights are full or quiet and the busiest or quietest one with its rooms, what that means (displacement and no-shows on full nights; empty rooms earn nothing on quiet ones), then check the booking limit, quote groups, or keep selling, with its button | Do the right next thing for these nights | Booking limit for full nights, groups for empty ones | Follows the counts and the user's settings |
| Coming four weeks: full, busy, quiet nights and a 28-night calendar with month labels; busy nights shaded darker the nearer they are to full; a line saying expected rooms are an average view and how many nights filled in the same month last year | Which nights to protect, where to check the booking limit | Pace and demand calendar in the weekly revenue meeting | Expected rooms (average view) |
| Link "What counts as full or quiet" (also on Forecast and Coming nights) opens Settings, where the user sets full from % and quiet under % (default 95 and 70, kept in the browser; revenue manager and front office only) | Each hotel reads "full" its own way; no industry standard | The cut-offs are the app's default, not a standard; Overview, Forecast and Coming nights follow the setting | Setting |
| Booking-limits link opens the month of the first full night, else next month | Go straight to where the limit matters | | |
| Recent decisions (shown above the months ahead), each with Remove | Shared record of what was decided, by whom, when; a decision no longer wanted can be removed | Revenue meetings keep decision records | Saved work |
| Months ahead: last year's revenue per room, rate, rooms sold, full nights, share of revenue from groups; each card says which month of last year the figures are from | Starting point for the month's rate; whether groups are welcome | Prior-year comparison for the booking window | Last year's actual |
| The recommended button in each month card is filled (Set rate when often full, Booking limit when some nights fill, Quote a group when rarely full) | From "welcome groups" straight to a quote | Same rule as the chip | |
| Sentence on each month card, with last year's numbers in it ("26 of 30 nights were full last year: demand beat the rooms, so hold the rate"): often full (a third or more), rarely full (a tenth or fewer), else some | Hold the rate, welcome groups, or check each night | Rule of thumb of this app, from the full-night count and the user's "full" setting; not an industry standard | Last year's nights |
| Show up (of bookings held a week ahead) | The cancellation allowance behind the booking limit | Show-up rate of bookings held a week ahead | Typical for the month, several years |
| Revenue per room by month, this year beside last; coming months shaded and clickable; a sentence "above last year in N of M months" | Where a coming month stands against last year; opens its rate | Year-on-year view | Actual |

### Forecast
| Shown | Decision / purpose | Basis | Strength |
|---|---|---|---|
| How far ahead: 1, 2, 4 or 8 weeks, with the dates covered | See demand before it arrives; the weekly meeting looks 1 to 4 weeks ahead, planning up to 8 | Forecast of rooms sold by night | Expected value |
| Full nights (e.g. 4 of 28), from the user's "full" setting | Which nights to protect | Compression nights | Average view: a night can still fill |
| Average per night, with its share of the rooms | How busy the whole period is | Same | Expected value |
| Busiest night, with its share of the rooms | The night needing most attention | Same | Expected value |
| Suggestion box: how many nights are nearly sold out, which weekday if they share one, the busiest with its rooms, why it matters (a room given to a group is lost to a guest paying more; a no-show leaves a room empty), the step (no group below the usual rate, check how many bookings to take) and the button; a line on the average view when last year filled more nights | Turn the count into an action | Displacement and no-shows on full nights | Rule of thumb read from the figures |
| Chart: share of the rooms each night, the nights just gone, the expected nights, a red line at the full setting, a quiet line when relevant, red dots on full nights, a line for all rooms | Find the counted nights on the curve and see how close the others come | Same | Expected value, straight lines between nights |

### Rate for a month
| Shown | Decision / purpose | Basis | Strength |
|---|---|---|---|
| Month, and the goal as a rise on last year (empty at first), with what it comes to in euros per room | Set the month's rate from a revenue-per-room goal | Budget and RevPAR target (year/season rhythm) | Goal entered by the person |
| Average rate to set, with a label "In line with the past" / "More than before" | The rate and whether the goal is realistic | Goal seeking against the highest rate on record and the biggest yearly rise | Model result under the stated guest reaction |
| Choice "how much do your guests watch prices" (A little, As usual, A lot), starting from the level set in Settings, with "a 10% higher rate sells about N% fewer rooms" and a link to change the numbers | Shows the assumption behind the answer | The data cannot measure how guests react | Assumption, stated |
| Suggestion box: the rate against last year's and the biggest rise on record, the rooms that would sell against last year, what that means, then set the rate and check bookings to take, or try a lower goal, or lower the goal when no rate reaches it | Turn the answer into a next step | Rate against rooms-sold trade-off | Read from the figures |
| Last year and now: last year's rate (marked "the highest on record" when it is), highest rate in the month if another year, biggest rise from one year to the next | Reality check of the goal | Historical rates | Actual |
| If guests react differently: the other two levels with rooms lost per 10% rise and whether the rate is more than before; comparison only; a line saying why a more price-aware market needs a higher rate | See how much the answer depends on the guess | Sensitivity of the answer | Assumption |

### Settings: guests and price
The three levels (a little, as usual, a lot) as "a 10% higher rate sells about N% fewer rooms", default 3, 5 and 7%, and which one answers; kept in the browser; sent to the model as its own three levels only when the hotel changed them.

### Booking limits
| Shown | Decision / purpose | Basis | Strength |
|---|---|---|---|
| Month; cost of moving a guest (Low / Usual / High, euros per guest shown, link to change the numbers); servicing cost of a room (optional) | Set the booking limit | Overbooking practice: walk cost and no-show | Cost levels are assumptions the hotel sets in Settings |
| Bookings to take at most each night, and the share of bookings held a week ahead that arrive | The limit to apply and why it is that many | Overbooking limit from cancellations | Estimate from past arrivals |
| Suggestion box: full nights last year, how often a guest has to be moved and at what cost, what the limit is worth over those nights; next step (hand the limit over and check nearly full nights, or the rate first when few nights fill, or the rate/groups when none) | Say whether the limit matters this month | Overbooking only bites on nights that fill | Actual full nights, estimate of the rest |
| If the month fills like last year: extra revenue (with the figure per full night), nights and guests moved, cost | What the limit earns and costs | Per-night result times the nights that filled | Estimate |
| Warning: guests arriving more often than a year ago | Lower the limit when arrivals rise | Show-up drift | Last three months vs same months a year earlier |

### Settings: moving a guest
What Low, Usual and High mean as times the night's average rate (default 1.25, 1.5, 2); kept in the browser; Booking limits and Coming nights offer them as the choice.

### Group quote
| Shown | Decision / purpose | Basis | Strength |
|---|---|---|---|
| Arrival, nights, rooms, rate offered (form opens empty) | The group's request | Group inquiry | Entered |
| "Do not go below" (busy nights) or "Start the talk at" (quiet nights), with the individual rate to start from | Quote and negotiate | Displacement of individual guests | Model result |
| Suggestion box: the offer against the individual rate and the floor, rooms worth giving, or on quiet nights the empty rooms and the money the group adds; next step (keep the request, offer fewer rooms, ask more) | Accept, counter or refuse | Same | Read from the figures |
| Busiest night | Move the dates for a lower floor | The busiest night sets the floor | Actual |
| Lowest rate per room by group size (only when not every room fits) | Counter-offer with fewer rooms | Rate depends on group size | Model result |
| Keep request | Compare groups that want the same week | Group displacement across a week | Saved work |
| Before you send the quote | Contract terms | Release date and attrition clauses are standard for groups | Pickup of groups booked this far ahead |

### Groups this week
| Shown | Decision / purpose | Basis | Strength |
|---|---|---|---|
| Kept requests (each can be deleted for good; deleting also removes the decision written when it was kept); rows to compare (a new row opens empty; the trash only takes it out of the comparison) | Which groups to take together | Group allocation across a week | Entered |
| Put first / needs at least; expected rooms used of the rooms held | Take or counter | Displacement | Model result |
| Suggestion box: what the groups put first bring, which other group is closest, button to counter it in Group quote with its dates and rate filled | Answer the groups | Same | Read from the figures |
| Week revenue split groups and individuals | Consequence of the choice | Same | Expected |
| Do not quote a night below (value of one room each night) | Do not sell individual rooms cheaper on those nights | Bid price of a room-night | Model result |

### Coming nights
See Director of rooms below.

### Reports
| Shown | Decision / purpose | Basis | Strength |
|---|---|---|---|
| Show by day, month, quarter, year; show revenue, rooms sold, average rate, revenue per room; segment and room type chips (double-click one to see only it) | Look at the trend of one kind of guest before quoting or setting a goal | Market segments and room types are what the hotel sells by | Actual |
| Suggestion box: last 12 months against the 12 before for the chosen guests (revenue, rooms sold, average rate), what that means, then Group quote (when only Groups is chosen) or Rate for a month | Turn the trend into a starting rate | Year-on-year comparison, the hotel's usual way to read a season | Actual figures, plain reading |
| Chart with the total of what is shown beside its title; revenue per room explained when a segment or room type is chosen (it is that part's share) | See the shape of the period | Revenue divided by all the hotel's rooms | Actual |
| Figures table with "Against a year ago" for days and months (not for quarters or years, where the first and last periods are partial) | Exact numbers and the change on last year | Same | Actual |

## Director of rooms
One account (Hoa Pham, `hoa@rooms.com`) with Today, Group quote, Groups this week, Coming nights and Settings, for the one property the person works at. The revenue manager has all eight screens and both properties.

**Why one role for reservations and the front office.** In hotel organisation texts the rooms division covers the front office and reservations; the director of rooms (also called rooms division manager) runs the division, and the front office manager and the reservations manager answer to that post, whose title varies by hotel (OpenTextBC, *Introduction to Tourism*, ch. 3; OpenWA, *Introduction to Hospitality*, 5.2). Job descriptions for the post add that it works with revenue management on rate strategy, inventory and group displacement (Zippia, "what a rooms director does": a job-description summary, weak evidence). The project's own domain report found "operations director" imprecise and kept reservations and front office apart; this role replaces both on one rule: the person who owns the rooms division answers the group requests and watches the coming nights. The screens below are shared with the revenue manager on purpose (the same question must give the same answer for both; consistency tests check it), except Today, which is this role's own. The wording follows the reader (for example the cost of moving a guest says "you set it" to the revenue manager and "the revenue manager sets it" to the director). The screens are the same ones the revenue manager has: the app does not give this person anything the data cannot support.

**What this role would have in a real hotel and the app does not.** Arrivals, in-house and overbooked nights for today (Cloudbeds, *PMS Daily Operations Guide*); block pickup, cut-off dates and rooming lists (Oracle Opera, *Group Pickup* and *Blocks by Cutoff Date* reports). The extract holds past bookings only: no bookings on the books for future nights, no contracted blocks, no rooming lists. None of this is shown, so no figure is invented; it needs the hotel's own property management system.

### Today
The director of rooms' home. Chosen from how PMS home screens are split by role: a front-desk view of the day against a manager view of the numbers (Stayntouch and Cloudbeds help pages, vendor documentation).
| Shown | Decision / purpose | Basis | Strength |
|---|---|---|---|
| The next three nights: rooms expected, stop-at limit, Full/Busy/Quiet | Which night to watch this morning | Start-of-day check of arrivals and overbooked nights (Cloudbeds); the app has no arrival list, so it shows the expected rooms and the limit | Expected value; limit is an estimate |
| Suggestion box: whether one of the three nights is expected full, and the limit; next step (check the bookings, line up a nearby hotel) or nothing to close | Act this morning or not | Same | Read from the figures |
| Group requests kept: name, first night, nights, rooms, rate offered; each opens its quote filled in | Which request to answer | Group enquiries awaiting a rate; the requests are what the person kept in the app | Entered |
| Suggestion box: requests falling in the same week to compare together, or the one arriving soonest | Order of answering | Competing groups share the same rooms | Read from the figures |
| Recent decisions (removable) | What was already decided | Team record | Saved work |

### Group quote, Groups this week
As above. The person who answers a group request needs the floor rate, the rooms worth giving and the week's allocation; reservations create and hold the block, sales negotiate, and the revenue manager supplies the floor (Cloudbeds group-rate guide, as read in the project's domain report, not opened again; Noone and Hultberg 2011, abstract only: sales and revenue management share rate setting, group acceptance and forecasting).

### Coming nights
| Shown | Decision / purpose | Basis | Strength |
|---|---|---|---|
| Suggestion box: how many of the next 14 nights are expected to be full and the busiest, the limit for tomorrow and for the farthest night; button to show the busiest | What to watch each morning | Daily sell limit; walk arrangements with nearby hotels | Read from the figures |
| Next 14 nights: rooms expected, stop-at limit, Full/Quiet marked, Busy only as grey text | When to stop taking bookings each night | Daily sell limit | Expected value; limit worked out from the whole month and the days ahead, not the weekday |
| Night detail: expected rooms, "close sales when the bookings in your reservation system reach N" | Compare with the bookings on the books | The app has no live booking count | Stated |
| Nights when a guest has to be moved (in 10); usually how many | Prepare rooms elsewhere | Walk risk | Model result |
| Cost per moved guest (the Usual level set by the revenue manager in Settings) | Cost of a walk | Walk cost practice | Assumption, stated |

Source basis: the front office checks arrivals and overbooked nights at the start of each day (Cloudbeds), and when a night is oversold the front office manager sets who is moved first, usually the lowest-rate individual guest and not groups or loyalty members (a shift checklist, `manifest.ly`: commercial, weak evidence). The app shows the limit and how often a guest has to be moved; it does not rank guests, since it holds no list of them.

### Settings
Full and quiet lines (shared with the revenue manager); the revenue manager alone sets the price reaction and the cost of moving a guest.
