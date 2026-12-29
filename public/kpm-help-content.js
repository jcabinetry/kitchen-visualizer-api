/* KPM operating manual. Keep screen names and instructions aligned with deployed features. */
(function(root){
"use strict";
const categories=[
["start","Getting started"],["reps","Sales team & onboarding"],["crm","Sales CRM & prospects"],["customers","Customers & approvals"],["demos","Demos, links & access"],["cabinet","Cabinet Visualizer"],["floor","Floor Coating Visualizer"],["money","Billing & commissions"],["workspace","Email, phone & Google"],["docs","Agreements & documents"],["support","Settings & troubleshooting"]
];
const articles=[];
const add=(id,category,title,summary,who,when,where,actions,steps,keywords="",note="")=>articles.push({id,category,title,summary,who,when,where,actions,steps,keywords,note});
add("daily","start","Daily owner checklist","Start with the important work instead of jumping between systems.","KPM owner","At the beginning of each workday.","Dashboard → Overview; then Sales, Customers and Workspace.",[["overview","Dashboard"],["onboarding","Pending approvals"],["sales-crm","CRM workspace"],["health","System health"]],[
"Open the Dashboard and review the available customer, sales and business metrics. Check the date period before comparing totals.",
"Open Customers → Pending approvals. Review newly submitted customer details and payment evidence before approving accounts.",
"Open Sales → CRM workspace and review overdue follow-ups, active opportunities and demo expiration. Filter by representative and product.",
"Open Workspace → Email for replies and check Activity/Notifications for integration or account issues.",
"Check Finances → Stripe billing for actual payments, and Commissions for amounts to reconcile. Run System health if anything looks out of sync."],"daily routine owner workflow priorities checklist");
add("navigation","start","Where is everything? Owner dashboard, sales and product systems","Understand what each main menu controls and which account to use.","Owner; representatives use their separate portal.","Whenever you need to find a feature.","Left navigation in KPM Admin.",[["overview","Dashboard"],["sales","Sales"],["products","Products"],["workspace-home","Workspace"]],[
"Dashboard: business overview and analytics. Customers: unified account directory, approvals, profiles and transfers.",
"Sales: CRM, prospects, team, invitations, performance, demos, Q&A and commissions. This is the owner view, not the representative login.",
"Finances: Stripe billing and commission records. Products: separate cabinet and floor product administration, catalogs and temporary PINs.",
"Workspace: assigned business emails/phones, email, Drive, contracts, Google tools and quick links. Settings: health and activity.",
"Use the Sales rep portal link in the sidebar to see the separate representative site. Use Help from the top bar for guides about your current screen."],"menu navigation location find tab where who what how admin dashboard sales rep portal visualizers settings");
add("lifecycle","start","Complete customer lifecycle: lead to paying customer","Follow one customer from first contact through product access and renewal.","Representative collects information; owner verifies payment and approves access.","Every new subscription or added product.","Sales → Prospects; Customers → Pending approvals; customer profile.",[["sales-pipeline","Prospects"],["onboarding","Pending approvals"],["customers","Customer directory"]],[
"Create a prospect with the correct business and contact details. Identify Cabinet Visualizer, Floor Coating Visualizer, or both.",
"Document outreach; use the call guide and schedule a follow-up. Offer a time-limited demo if appropriate.",
"When the customer is ready, submit the sale/onboarding details with the chosen product, plan, contact, and payment information.",
"Owner reviews pending approvals, validates the customer and agreement, and checks actual payment. Approve the correct product account.",
"Open the customer profile. Confirm assignment, access, plan, quota, catalog, branding and signed documents. Provide the correct hosted link or iframe and test it.",
"Reconcile payments and commissions with Stripe and review usage at renewal. Handle additional preview packs separately."],"start to finish workflow sale new business customer activation launch");
add("identity","start","How customer accounts, product accounts and keys relate","One business can have both visualizers; keep their subscriptions and access distinct.","Owner and representative.","Before creating or changing an account.","Customers → All customers → selected product profile.",[["customers","All customers"],["products","Products"]],[
"Search for the business name and email before adding a customer to avoid duplicates.",
"Check the product on every account: cabinet and floor are separate subscriptions, quotas and access settings even for the same company.",
"Open the matching product profile; confirm the company name, selected plan and representative.",
"A company key identifies the correct product access configuration. Use the generated customer link or iframe instead of copying keys from another account.",
"Keep private owner credentials, service secrets and customer keys out of public support messages. Treat demo PINs as temporary access, not permanent account credentials."],"companykey company key two subscriptions duplicate account tenant id identity");
add("roles","start","Owner versus sales representative permissions","Know what the owner controls and what the salesperson can do.","Owner and all sales representatives.","Before granting access or troubleshooting missing buttons.","Sales → Team; separate Sales rep portal.",[["sales-team","Team"],["rep-invitations","Invitations"],["customers","Customers"]],[
"Owner uses KPM Admin to manage team, customer assignments, approvals, compensation, product catalogs, billing and integration settings.",
"Representatives use their own login at sales.kpmvisuals.com to work assigned leads, follow-ups, demos, customers and earnings.",
"Provide an onboarding link rather than the owner's credentials. Assign the correct representative email and product/customer responsibilities.",
"Owner-only actions remain owner-only, including changing compensation, transferring ownership and reconciling payments.",
"If someone sees the wrong screens, confirm their login and account role rather than sharing the owner password."],"roles access permission owner employee salesperson permissions");
add("invite","reps","Onboard a brand-new sales representative","Create one private invitation for the rep's account, agreement and approved Google setup.","Owner prepares and approves; rep completes and signs.","Before the representative starts work.","Sales → Invitations.",[["rep-invitations","Create onboarding invitation"],["sales-team","Manage team"]],[
"Open Invitations and choose a new representative. Enter legal name, preferred username, assigned business email, optional Voice number and sign-in/contact email.",
"Set the initial and recurring commission rates, agreement terms, classification and link expiry. Select only the Google account/licensing options that you intend to authorize.",
"Review the individualized agreement preview, verify the dollar/rate terms, and approve the company electronic signature before generating a link.",
"Copy the private onboarding link and send it to the intended representative through a trusted channel.",
"The representative opens the link, reviews the agreement, enters their own password and signs. They should keep the password private.",
"Refresh the invitation/team status. Verify completed agreement, representative account, Google provisioning results, and any remaining phone setup. Test representative login and assigned tools."],"hire hiring new sales rep employee create onboarding invite link one click login password");
add("existing-rep","reps","Onboard an existing representative without deleting them","Use an existing account invitation to collect a signed agreement while preserving sales history.","Owner and existing representative.","If a representative was manually created or needs to complete onboarding.","Sales → Invitations → existing representative.",[["rep-invitations","Existing representative invitation"],["sales-team","Team"]],[
"Find the existing representative in Team and confirm their username, email and current account status.",
"Choose existing representative in Invitations and select the correct person. Review rates inherited from the existing account; if changes are appropriate, edit Team first.",
"Confirm the intended company email; if a Google account already exists, verify that account instead of asking the system to create a duplicate.",
"Complete and preview the agreement, approve the company signature and send the new private link.",
"The rep signs and completes onboarding using the existing account. Refresh Team and verify the signed agreement and account identity.",
"Do not delete a representative just to collect a signature. Customer assignments, recorded payments and sales history may rely on that ID."],"existing user already created duplicate re-onboard reonboard signed agreement delete account");
add("compensation","reps","Set compensation, tiers, recurring commissions and pay terms","Fill the individualized compensation schedule for each invitation.","Owner; obtain appropriate professional review for agreement terms.","Before sending an invitation or changing agreed rates.","Sales → Invitations; Sales → Team.",[["rep-invitations","Compensation schedule"],["sales-team","Team"],["sales-commissions","Commission records"]],[
"Enter the initial commission percentage and recurring base percentage. Confirm they match the actual agreement for this representative.",
"Choose no tiers/flat rates or custom tiers; describe threshold, measurement period, applicable revenue and rates when custom tiers apply.",
"Select how annual plan payments are treated; specify exact calculation terms instead of assuming a monthly-equivalent or full annual rule.",
"Choose pay frequency and enter exact earning conditions, payment dates and rules for refunds/adjustments.",
"Choose the post-termination recurring commission treatment; complete the classification and wage/overtime or contractor terms after appropriate review.",
"Review the personalized PDF and its compensation schedule before signing. Reconcile custom terms manually against actual recorded payments."],"50 20 10 percent rate tier thresholds annual plan annual monthly schedule salary pay date termination contractor employee compensation form","The CRM calculates recorded-payment commissions from assigned rates. A custom tier, annual treatment, wage arrangement or other written term is not automatically implemented as a payroll calculation just because it appears in the agreement.");
add("rep-defaults","reps","Reuse onboarding defaults for future representatives","Save standard agreement settings without skipping individual review.","Owner.","When setting up multiple sales representatives.","Sales → Invitations → company defaults.",[["rep-invitations","Invitation defaults"]],[
"Open the invitation form and identify the company default options.",
"Enter your regularly used terms, signature information and standard choices; save defaults where offered.",
"For each new invitation, confirm the person's name, email, username, rate, classification and all individualized terms.",
"Review the generated agreement preview and correct any default that does not apply before authorizing the company signature.",
"Send a new single-use link for each person. Never reuse another representative's invitation."],"template standard defaults prefill reusable agreement");
add("signing","reps","Send, review, sign and track the onboarding agreement","Understand which parts are completed by the owner and which by the representative.","Owner and rep.","During onboarding or when an agreement needs completion.","Sales → Invitations; Sales → Team → Documents.",[["rep-invitations","Invitations"],["sales-team","Team"]],[
"Finish all required onboarding fields and generate the personalized agreement preview.",
"Read every page and confirm the name, business, compensation schedule and terms before approving company signature.",
"Generate the private link, copy it, and deliver it directly to the rep. Do not post the link publicly.",
"The rep opens the link and reviews the actual agreement, sets their password and signs under their own name.",
"Refresh the invitation status and locate the completed agreement in the representative's documents.",
"If an invitation is expired or incorrect, revoke or replace it as appropriate and send a fresh invitation. Never ask someone to sign a stale or incorrect document."],"esign electronic signature sign contract send invitation expired revoke resend agreement onboarding");
add("passwords","reps","Reset representative password, account access and login","Restore access securely without collecting permanent passwords.","Owner resets access; rep chooses their own password.","When a rep cannot log in or access needs to be revoked.","Sales → Team; representative portal.",[["sales-team","Manage team"],["rep-invitations","Invitations"],["external:sales","Sales rep portal"]],[
"Confirm the username and whether the rep is using the correct portal, not the owner admin or Google login.",
"Open Team → Edit salesperson to manage account details and password/reset options available there.",
"Use an approved recovery or onboarding process and have the person choose a private password. A Google password is separate from the portal password.",
"If access must be stopped, use Block access and independently address Google account/session access if applicable.",
"Verify their access status and have the rep test login in a private browser. Do not email or store permanent passwords in notes."],"forgot lost password pin reset login sign in credentials view stored password","Owner access to administration does not require being able to read a representative's permanent password.");
add("offboard","reps","Delete, block or offboard a sales rep and transfer customers","Preserve sales records and handle account ownership before offboarding.","Owner.","When someone leaves, changes roles or was created in error.","Sales → Team → Transfer customers / Block access / More.",[["sales-team","Team"],["customers","Customer assignments"],["sales-commissions","Commissions"]],[
"Open the representative's Team card and review their customers, agreement, recorded activity and payment history.",
"Use Transfer customers to move product accounts to an appropriate rep or Unassigned. Check the selected product accounts before submitting.",
"Reconcile prior commissions and applicable continuing rights against the signed agreement. Transfers do not rewrite previous payments and commissions.",
"Block access to the rep portal and handle Google Workspace/Voice access separately where applicable.",
"Only use Delete account for an eligible account with no protected sales history. If deletion is refused, retain the account and block it; do not force-delete records."],"delete sales rep delete representative employee salesperson offboard termination remove unassigned transfer history");
add("rep-edit","reps","Edit representative profile, commission rates or demo allowance","Find the controls for a rep's name, access, rates and demo quota.","Owner.","When a rep's details, role or approved limits change.","Sales → Team.",[["sales-team","Edit representative"],["communication-accounts","Communication accounts"],["rep-invitations","Agreement invitations"]],[
"Find the correct representative in Team. Open Edit salesperson to review account information and current rates.",
"Make authorized changes to profile or commission settings and save. Verify the displayed rate and identity after refreshing.",
"Use Demo allowance to review or update their approved demo AI request limit; confirm the period and remaining use.",
"Manage business email and phone assignments in Workspace → Communication accounts, and verify the actual Google account/license separately.",
"If proposed changes affect agreed compensation, review and document the updated agreement rather than treating a screen edit as a signed amendment."],"edit salesperson profile name phone email address percent commission allowance quota");
add("rep-ready","reps","Verify a new rep is ready to work","Check all account and onboarding requirements before the first calls.","Owner and representative.","Immediately after onboarding and before first outreach.","Sales → Team / Invitations; Workspace → Communication accounts.",[["sales-team","Team"],["rep-invitations","Invitation status"],["communication-accounts","Communication accounts"],["external:sales","Sales rep portal"]],[
"Verify that the invitation is completed and signed agreement is available. Confirm the Team account is active and correct.",
"Have the representative sign in to the rep portal with their own username/password and test seeing their assigned workspace.",
"Verify their business Gmail login, assigned Workspace license and receiving/sending test email.",
"If using Voice, verify the license and assigned phone number in Google Admin; set up Voice on the phone and make a test call.",
"Ask the representative to open their Call Guide, practice a call, enter a test prospect only if appropriate and confirm follow-up and demo instructions."],"checklist first day ready hire setup iphone test");
add("rep-daily","crm","Representative daily workflow and first calls","A practical sequence for sales reps to follow every day.","Sales representative; owner supervises.","Every workday.","Sales rep portal → Dashboard, Leads, Tasks, Call Guide, Demo Center.",[["external:sales","Sales rep portal"],["sales-crm","Owner CRM"],["sales-performance","Performance"]],[
"Sign in to the representative portal and review Dashboard, Tasks and pending follow-ups.",
"Review Leads/Pipeline. Open the business record, check contact details, last outcome and product interest before calling.",
"Open Call Guide for the correct product and use your assigned business phone or email. Respect opt-outs and approved outreach rules.",
"Log the contact outcome with a useful note and schedule the next follow-up. Do not mark a prospect sold before a real sale.",
"Use Demo Center or the prospect's available demo actions if a demonstration is agreed. Record the demo and next step.",
"Review My Customers, My Earnings and Notifications at the end of the day; ask the owner to resolve missing information or approvals."],"rep dashboard sales tasks daily calling cold call script routine");
add("prospect","crm","Create, edit and organize a prospect","Add a real business to the sales pipeline and avoid duplicate contacts.","Representative or owner.","Before the first outreach or when new details arrive.","Sales → Prospects; rep portal → Leads.",[["sales-pipeline","Prospects"],["sales-crm","CRM workspace"],["external:sales","Rep portal"]],[
"Search existing prospects/customer records for the business and contact before adding a duplicate.",
"Use Add lead or Add prospect. Enter the company, contact and reliable phone/email details, product interest and relevant notes.",
"Save the prospect. Open the saved record and verify the contact details and representative ownership.",
"Record calls, emails, texts, outcomes and next follow-up as they occur. Keep the pipeline status accurate.",
"Remove an erroneous unsold contact only using the permitted delete action; do not delete records with real sale/payment history."],"add contact new lead edit remove delete pipeline business company");
add("lead-finder","crm","Find new businesses using Lead Finder","Use discovery results as potential leads, then verify and add them to the pipeline.","Representative or owner where available.","When building a new prospect list.","Rep portal → Lead Finder.",[["external:sales","Lead Finder in rep portal"],["sales-pipeline","Owner prospects"]],[
"Open Lead Finder and enter the intended business type and service area. Select the relevant product or search context where offered.",
"Use Find businesses and review the returned businesses; inspect the listing/source and confirm the details are appropriate before use.",
"Check for existing leads/customer records. Select useful results and use Add to pipeline where available.",
"Verify contact information and use approved outreach practices. Do not assume public listings contain permission for all contact methods.",
"If searches fail, check the error, connectivity and integration configuration; report the exact issue to the owner."],"search businesses lead generation ai find companies local prospects cost credit","Search provider/AI usage may have costs; this Help Center search itself does not.");
add("activities","crm","Log a call, text, email and outreach outcome","Keep the customer record current so both owner and rep know what happened.","Representative.","Immediately after every attempted or completed contact.","Rep portal → Leads/Pipeline; Sales → CRM workspace.",[["external:sales","Rep portal"],["sales-crm","CRM workspace"]],[
"Open the correct prospect/customer record before placing the call or sending the message.",
"Use the assigned business communication account. Open Google Voice or Gmail from the appropriate portal when available.",
"Use the available log/outcome action; choose call, text or email and record the actual result and relevant notes.",
"Set the next follow-up date and update stage only when the real conversation supports it.",
"Confirm the entry appears in the record and owner reporting. Opening another app or sending a message alone does not necessarily log the CRM activity."],"call log text email communications activity outcome contact history notes");
add("pipeline","crm","Manage stages, tasks and follow-up reminders","Move prospects through the pipeline based on real outcomes.","Representative; owner monitors all representatives.","After contact and during daily review.","Sales → CRM workspace → Pipeline or Tasks.",[["sales-crm","CRM workspace"],["sales-pipeline","Prospects"],["external:sales","Rep portal"]],[
"Filter the owner CRM by representative and visualizer to locate the correct pipeline.",
"Open Pipeline to review each stage and open a prospect record to update real progress.",
"Add or update follow-up tasks with a useful next action and due date; distinguish completed tasks from pending ones.",
"Review Tasks for overdue and upcoming contacts and act on them.",
"Mark a task complete only after the action is taken. Do not treat a stage change or a demo as a confirmed sale."],"pipeline stage followup follow-up next task reminder due date overdue callbacks");
add("call-guide","crm","Use the Cabinet and Floor sales call guides","Find the right talking points, guided responses and answers during a call.","Representative; owner maintains guidance.","Before and during customer calls.","Sales rep portal → Call Guide; owner Sales → Sales Q&A.",[["external:sales","Rep call guide"],["sales-qa","Owner Sales Q&A"]],[
"Select the Cabinet Visualizer or Floor Coating Visualizer guide before speaking with a prospect.",
"Review the opening statement and practice the call. Follow the guided branches for the customer's actual response.",
"Use the question search or the suggested next answers to locate product, pricing or objection guidance.",
"Do not guess about technical features, legal commitments, pricing or customer limits. Submit unanswered questions for owner review.",
"After the call, log the result and any promised follow-up; send the correct product demo when appropriate."],"script objections guided call questions answers faq next branch practice pitch");
add("qa-owner","crm","Answer an unanswered sales question and maintain the call guide","Use owner-reviewed answers so reps receive consistent information.","Owner.","Whenever a rep submits a question or policy changes.","Sales → Sales Q&A.",[["sales-qa","Sales Q&A"],["external:sales","Rep call guide"]],[
"Open Sales Q&A and select the relevant visualizer or pending question.",
"Review the original question, where it arose and the current guide content before writing an answer.",
"Enter verified information in your own words. If using Answer with AI, supply the facts and review its proposed response and placement.",
"Correct unsupported promises, pricing, limits or product claims. Save the approved answer in the applicable guide entries.",
"Test search and the relevant guided call branch from the rep portal; ensure the answer appears in the right product guide."],"answer with ai sales questions owner unanswered add edit FAQ script guide","AI-assisted answer generation is a separate feature and may incur AI usage. Never send unreviewed promises.");
add("performance","crm","Review sales performance and activity by representative","Understand calls, follow-ups, demos, sales and commissions without mixing metrics.","Owner.","Daily or weekly; before coaching or reconciling commissions.","Sales → Performance; CRM workspace.",[["sales-performance","Performance"],["sales-crm","CRM workspace"],["sales-commissions","Commissions"]],[
"Select the reporting period and representative where filters are available.",
"Review logged contact activity separately from successful conversations, opportunities and confirmed sales.",
"Compare demo activations and follow-ups with actual paid customer conversion; a demo is not a paid sale.",
"Inspect missing records or unexpected totals in the customer/prospect record and confirm filters are correct.",
"Reconcile actual commission amounts with confirmed payments in Finances, not with projected opportunity revenue."],"stats reports activity calls sales metrics rep performance conversion");
add("rep-earnings","crm","Where representatives see their customers, earnings and profile","Help reps find their own data without exposing owner-only controls.","Representative.","When reviewing work, contact settings or pay records.","Sales rep portal → My Customers, My Earnings, My Profile.",[["external:sales","Sales rep portal"],["sales-team","Owner team"],["sales-commissions","Owner commissions"]],[
"Open My Customers to see the product accounts assigned to you and check their available details.",
"Open My Earnings and choose the relevant period; refresh and compare with recorded payment/commission entries.",
"Open My Profile to review your account information and assigned communications; report errors to the owner.",
"Use Notifications and Resources for available updates and materials.",
"If an assigned customer or payment appears missing, provide the owner with the product, business and payment reference; never create a duplicate payment to fix a display issue."],"rep earnings commission paycheck my customers profile resources notification");
add("approval","customers","Approve a new paying customer or product subscription","Review a pending submission before activating access.","Owner; rep submits the customer information.","When a sold customer is submitted for approval.","Customers → Pending approvals.",[["onboarding","Pending approvals"],["customers","Customer directory"],["payments","Stripe billing"]],[
"Open Pending approvals and select the submitted business. Check name, contact, product, plan, representative and whether a duplicate account exists.",
"For new subscriptions to either product: Showroom & Sales — $149/month, 50 previews, showroom/sales edition only; Lead Generation — $199/month, 100 previews, website lead edition only; Complete Package — $299/month, 250 shared previews across both editions of that product. One-time setup: Cabinet $225; Floor Coating $299. Every package includes a branded Customer Portal, configured catalogs and support; homeowner lead inbox and alerts are for Lead Generation and Complete. Cabinet and Floor have separate subscriptions and balances.",
"Use https://www.kpmvisuals.com/packages or https://www.kpmvisuals.com/payment. Select the exact product and package, verify the monthly amount, open Continue to Stripe, and use the separate Pay Setup Fee checkout for that product. If any amount or product is wrong, stop and ask the owner. The owner verifies both actual payments and signed terms before activation or commission recording.",
"Starter, Professional, Premium and other historical plan names are not new-sale options. Existing customers retain their signed pricing, access and preview allowance until the owner approves an explicit change; never reprice or migrate them automatically.",
"Confirm the agreement and payment terms; compare payment evidence with Stripe or the actual payment provider.",
"Review the product configuration and requested access before authorizing activation. Do not approve unpaid/test invoices as real sales.",
"Use the offered approval/activation action and check its result. If a step fails, inspect the status before retrying to avoid duplicate records.",
"Open Customers → All customers, find the product account, and verify active state, correct plan, catalog, quota and representative. Deliver and test the customer's access link."],"pending activate approval sold sale customer onboarding stripe verify payment");
add("customer-profile","customers","Find and manage a customer profile","Use the unified directory to reach the exact product settings.","Owner.","Whenever a customer calls, renews or needs changes.","Customers → All customers → Open profile.",[["customers","Find customer"]],[
"Use Find customer or Customers → All customers; search by business/customer name or relevant filters.",
"Check product, status, representative and plan on matching rows. A company can have a cabinet account and a floor account.",
"Open profile on the correct row. Use Manage customer for account details and Visualizer access for generated links.",
"Review Edit company details, Edit plan / access, Add preview pack, signed documents, branding and catalog options as needed.",
"Refresh and test the intended account after changing anything. Do not assume an edit to one product automatically changes the other."],"profile directory search customer company details open find account card edit");
add("manual-customer","customers","Create a customer manually in a product admin","Use direct product account creation only when the normal approval workflow is not appropriate.","Owner.","For an authorized manual setup, migration or controlled test account.","Products → Cabinet admin or Floor admin → New customer.",[["cabinet","Cabinet admin"],["floor","Floor admin"],["customers","Customer directory"]],[
"Search both the unified customer directory and the relevant product admin before creating a new account.",
"Open the correct product admin and select New customer. Enter verified company/contact information and the intended plan/access limits.",
"Set the intended branding, catalog and product-specific options where available; save the customer.",
"Check the resulting product account and use its generated access links; do not reuse another company's key.",
"Return to the unified directory and confirm synchronization and sales assignment. A manual product account does not automatically prove a signed sale or payment."],"manual account new customer create product admin test company");
add("customer-settings","customers","Edit a customer's company information, plan, logo or access","Know where to change customer settings without touching unrelated records.","Owner.","When a customer changes company details or approved subscription configuration.","Customers → All customers → Open profile.",[["customers","Customer profiles"],["cabinet","Cabinet admin"],["floor","Floor admin"]],[
"Find the correct business and product account; open its profile.",
"Use Edit company details for name/contact information. Use Edit plan / access for the authorized product plan, status or limits.",
"Open Manage branding / catalogs for the actual product-specific presentation settings. Confirm the selected logo and catalog.",
"Save and check the displayed result, then open the actual customer links in a private browser window.",
"Check Stripe separately if their subscription price, billing interval or cancellation is changing. Product access settings are not a guarantee that Stripe billing changed."],"edit change plan subscription name logo branding company information access");
add("transfer","customers","Transfer customer accounts or make them unassigned","Move ownership without rewriting past payment history.","Owner.","When rebalancing accounts or offboarding a representative.","Customers → All customers → Bulk assignment and transfers.",[["customers","Customer transfers"],["sales-team","Sales team"]],[
"Open the directory and filter by current representative and product or status as appropriate.",
"Expand Bulk assignment and transfers. Select specific rows or Select matching accounts (up to the shown limit of 200).",
"Review the exact accounts selected. Choose the new representative or Unassigned when appropriate.",
"Review future ownership/rate implications before confirming the transfer; verify the result in the directory and transfer history.",
"Check both products if the same business has more than one product account. Past payment and commission records are unchanged."],"bulk transfer reassign unassigned remove rep assignment owner customers 200");
add("quota","customers","Monthly preview allowance and subscription usage","Find how much a customer has used and what is remaining.","Owner; rep may explain the plan.","At renewal, when a customer runs out, or when investigating limits.","Customers → Open profile → plan/access and usage.",[["customers","Customer profile"],["cabinet","Cabinet admin"],["floor","Floor admin"]],[
"For new subscriptions to either product: Showroom & Sales — $149/month, 50 previews, showroom/sales edition only; Lead Generation — $199/month, 100 previews, website lead edition only; Complete Package — $299/month, 250 shared previews across both editions of that product. One-time setup: Cabinet $225; Floor Coating $299. Every package includes a branded Customer Portal, configured catalogs and support; homeowner lead inbox and alerts are for Lead Generation and Complete. Cabinet and Floor have separate subscriptions and balances.",
"Starter, Professional, Premium and other historical plan names are not new-sale options. Existing customers retain their signed pricing, access and preview allowance until the owner approves an explicit change; never reprice or migrate them automatically.",
"Find the correct product account and review the plan, subscription allowance and displayed usage/reset period.",
"Distinguish monthly included previews, additional purchased packs and temporary demo allowances. They are separate balances.",
"Refresh the usage display and check the correct product and period before assuming a limit is wrong.",
"If a customer has exceeded the included allowance, verify any remaining purchased preview credits or arrange an approved plan/pack change.",
"A customer preview allowance is charged on a successfully returned generation, not a failed request: a failed generation releases its reserved preview. A returned image that is not to the customer’s liking may still count; submit the actual product, account, time and outcome to KPM for review before offering any adjustment. Private sales-practice usage has separate rules and dispatched AI requests count even if the provider fails."],"usage limit monthly reset renewal AI credits previews count failed unusable requests subscription");
add("packs","customers","Add purchased preview packs that roll over","Record additional purchased previews without resetting the base plan.","Owner.","After a customer purchases an approved additional pack.","Customers → Open profile → Add preview pack.",[["customers","Add preview pack"],["payments","Verify Stripe payment"]],[
"Confirm the customer's actual pack payment and product account. Open the correct profile.",
"Choose Add preview pack and enter the purchased quantity (within the form's allowed range).",
"Enter the unique Stripe payment or invoice ID and confirm the pack. Do not record the same purchase twice.",
"Refresh the account and verify the additional credit balance. Additional preview packs: 25 for $19, 50 for $35, 100 for $59, or 250 for $129. Purchased previews are separate by product, used only after included monthly previews are exhausted, and unused purchased previews carry forward. Included monthly usage resets by UTC calendar month; it does not roll over. Contact KPM to purchase a pack.",
"Keep the payment reference for reconciliation. If the pack is missing or credited to the wrong product, investigate rather than creating a duplicate entry."],"extra add additional previews purchase credits rollover prepaid pack top up reset");
add("cancel","customers","Deactivate, reactivate or cancel a customer","Separate access control from actual billing changes.","Owner.","For a confirmed cancellation, pause, reactivation or approved access issue.","Customers → profile; Products → product admin; Finances → Stripe billing.",[["customers","Customer profile"],["payments","Stripe billing"],["cabinet","Cabinet admin"],["floor","Floor admin"]],[
"Confirm the customer's request, product, account, subscription and applicable terms. Preserve necessary records and agreements.",
"Determine whether the change is only product access or also a Stripe subscription cancellation/pause/refund.",
"Use product access controls such as Deactivate or Reactivate for the correct account and verify the new state.",
"Use Open Stripe to make any authorized actual billing change; the KPM Payment Manager is read-only.",
"Check the product link and actual Stripe subscription state, and reconcile the effective date and any earned commissions. Do not delete the account merely to stop access."],"cancel subscription stop pause deactivate reactivate delete account refund churn");
add("demo-owner","demos","Create and send a temporary demo invitation","Give a prospect temporary access to one or both visualizers.","Owner.","Before a prospect needs a trial or live demonstration.","Sales → Demos → Create demo invitation.",[["demos","Demo Center"],["cabinet-demo","Cabinet PINs"],["floor-demo","Floor PINs"]],[
"Open Demo Center and select Cabinet, Floor or both products according to what the prospect needs.",
"Set the available duration (often 24 hours) and preview limit. Confirm the prospect and product context as shown.",
"Generate the demo invitation. Review each product PIN, expiration and any errors before copying the instructions.",
"Use Copy demo invitation and send only the intended customer-facing instructions. When both products are selected, confirm both separate PINs are present.",
"The demo uses a separate built-in product template (ABC Cabinets or ABC Epoxy); it is not a customer account. Its preview allowance and demo activity are tracked by PIN under Demos, not in customer subscription counts, revenue or commissions. Retired sample customer records are preserved for rollback and excluded from customer lists.",
"Track expiry and usage in Demos/CRM. Refresh the demo status before offering a renewal or replacement."],"demo free trial 24 hour activation generate invitation PIN expiry customer demo both ABC Epoxy ABC Cabinets demo branding demo template sample customer missing customer list separate demo usage");
add("demo-rep","demos","Representative demo activation from a prospect or Demo Center","How a rep creates a controlled demo for a customer.","Representative; owner controls allowance.","When a qualified prospect requests a demonstration.","Rep portal → prospect / Demo Center.",[["external:sales","Rep Demo Center"],["sales-crm","Owner CRM"],["demos","Owner demos"]],[
"Sign in to the rep portal and open the correct prospect or Demo Center. Confirm the correct visualizer.",
"Review remaining demo allowance and active demos before creating another one.",
"Use the available Activate demo or demo invitation action, select the approved product and enter required prospect details.",
"Wait for the result and copy the generated PIN/instructions. Verify the expiration and ensure it opens the intended product.",
"Record the follow-up and review demo status. If activation fails, capture the error and check allowance/expiry before retrying."],"activate demo button not working rep PIN demo allowance prospect automatic demo");
add("demo-expiry","demos","Find expired demos, retry access and manage PINs","Locate PIN expiration, preview limits and demo status.","Owner or rep for assigned demos.","When a demo fails, expires or needs authorized replacement.","Sales → Demos / CRM workspace → Demo PINs; Products → product PINs.",[["demos","Demo Center"],["sales-crm","CRM demo status"],["cabinet-demo","Cabinet PINs"],["floor-demo","Floor PINs"]],[
"Find the demo record using the prospect, representative and correct product. Refresh demo status.",
"Check its expiration time, use/preview limit and active status. Cabinet PINs and floor PINs are not interchangeable.",
"Open the customer-facing demo link and enter the correct PIN only within its valid period.",
"If a demo is expired or exhausted, decide whether a new authorized demo is appropriate. Generate a replacement using the normal controls.",
"Send only the new current instructions and log the follow-up. Do not extend an expired demo by sharing a paid customer's credentials."],"pin invalid expired expiration retry demo renew status preview limit remaining");
add("demo-limits","demos","Understand rep demo AI allowance versus customer preview limits","Avoid confusing demo usage with paid subscription credits.","Owner and representative.","When a demo limit is reached or a rep needs an allowance change.","Sales → Team → Demo allowance; Sales → Demos.",[["sales-team","Demo allowance"],["demos","Demo records"],["customers","Paid customer usage"]],[
"Review the representative's demo allowance and period in Team.",
"Check the specific demo invitation's limits and expiry in Demo Center. A per-demo limit is not the same as the overall rep allowance.",
"Review the paid customer's monthly/purchased preview balance in their product profile separately.",
"Approve and save any authorized change to the rep's demo allowance; check the updated display.",
"If activation fails despite available quota, record the exact error, product, representative and time. Check System health rather than repeatedly creating PINs."],"demo AI requests credits quota unlimited allowance 100 rep limits");
add("access","demos","Copy an individual customer's hosted visualizer link or iframe","Find the correct cabinet or floor link for each customer and edition.","Owner.","After account activation or when a customer needs website access.","Customers → Open profile → Visualizer access / Open links & iframe codes.",[["customers","Customer directory"],["cabinet","Cabinet admin"],["floor","Floor admin"]],[
"Open the exact customer product profile. Check company, active access, branding and catalog.",
"Open Visualizer access or Open links & iframe codes. Choose the correct lead-generation or showroom/sales version.",
"Copy the generated hosted link if KPM is hosting it. Copy the offered iframe code if the customer is embedding the visualizer on their website.",
"For both products, repeat for the other customer's product account. Never use another company's link or key.",
"Open the copied link in a private window and confirm it opens the correct customer branding, appropriate version and allowable access. For iframe, test the actual published customer website on desktop and phone."],"hosted link iframe embed webador website copy showroom lead generation version companykey customer url");
add("editions","demos","Showroom/sales versus lead-generation visualizer","Choose the edition that matches how the customer wants to use it.","Owner and representative.","During sales, onboarding and link setup.","Customers → profile → Visualizer access; product admin.",[["customers","Visualizer access"],["cabinet","Cabinet versions"],["floor","Floor versions"]],[
"Ask whether the tool is for staff-led consultations/showroom presentations or for website visitors and lead generation.",
"For new Cabinet and Floor accounts, Showroom & Sales includes only the showroom edition ($149/month, 50 previews), Lead Generation includes only the lead edition ($199/month, 100 previews), and Complete includes both ($299/month, 250 shared previews). Cabinet setup is $225, Floor setup $299. Existing contracts retain their terms. Select an included edition in the product account's generated links.",
"Open the generated link and check its visible controls, branding and intended workflow. Different editions may expose different features.",
"For hosted access copy the appropriate URL; for a website use the offered embed code and follow the website's embed process.",
"Do not interchange a temporary sales demo PIN or the owner administration link with a production customer link."],"lead gen lead generation showroom sales premium custom edition version choose difference");
add("embed","demos","Install a visualizer on Webador or another website","Use the generated iframe and check the actual website experience.","Owner or customer's authorized website editor.","After choosing a product and edition.","Customer profile → Visualizer access; customer website editor.",[["customers","Find embed code"],["links","Quick links"]],[
"Copy the iframe generated for the correct product, customer and edition. Preserve its URL and attributes.",
"Open the website editor and add an HTML/embed block that supports iframe code. Paste the offered code; do not publish owner/admin links.",
"Save and preview the website. Check that the full visualizer can be reached without clipped controls or unusable nested scrolling.",
"Publish the page and test on desktop and a phone in a private window. Confirm the correct branding, catalog and access.",
"If it is blocked, inspect the iframe URL, site embed restrictions and account status; avoid replacing the customer company key as a guess."],"webador iframe html install embed responsive height double scroll clipping website publish");
add("qr","demos","Use QR or mobile camera photo upload","Send a room/floor photo from a phone to the intended desktop session where supported.","Visualizer user or salesperson.","At a showroom consultation or when the photo is on a phone.","Customer's showroom visualizer; its photo-upload area.",[["customers","Find correct visualizer link"],["cabinet","Cabinet access"],["floor","Floor access"]],[
"Open the appropriate customer's showroom/sales visualizer on the desktop and confirm the intended product.",
"Use the photo upload or QR upload option if that edition offers it. Scan the displayed current QR with the phone camera.",
"Follow the mobile page instructions to choose or capture an authorized photo; wait for upload confirmation.",
"Return to the same desktop session and confirm the correct photo appears before generating a preview.",
"If QR upload is not available or the upload fails, try the normal photo upload/camera option and confirm session, permission and file requirements."],"qr scan phone iphone android camera upload desktop mobile picture transfer");
add("cab-preview","cabinet","Create a cabinet visualization from a customer's photo","Use the actual cabinet layout and available style/color controls.","Customer or salesperson.","During a cabinet design consultation or demo.","Cabinet Visualizer customer-facing showroom/lead edition.",[["customers","Find customer's cabinet link"],["cabinet","Cabinet admin"]],[
"Open the correct customer-facing cabinet link. Upload a clear, authorized kitchen photo; confirm it appears in the workspace.",
"Select the intended door style and colors from the configured catalog. Use base, upper or island selections where that edition offers them.",
"Select supported hardware, finish and layout options based on what the customer offers. Review the choice before generating.",
"Generate the visualization and wait for the result. Compare original and generated image, checking cabinet layout, door style, colors and hardware.",
"Use the available download/design packet or proposal tools if offered in that edition. Explain that AI previews are illustrative, not guaranteed final materials, exact measurements or construction drawings."],"cabinet kitchen render preview photo doors shaker slab raised panel uppers bases island extend hardware proposal design packet download");
add("cab-catalog","cabinet","Create a Cabinet catalog with the Manual Builder","Build a reusable manufacturer catalog of doors and finishes.","Owner/catalog manager.","When adding new manufacturer materials or customer-specific options.","Products → Cabinet catalogs.",[["cabinet-catalog","Cabinet catalog manager"],["cabinet","Cabinet admin"]],[
"Open Manufacturer Catalog Manager and choose Manual Builder or Start New Blank Catalog. Name the catalog accurately.",
"Add door names, styles and appropriate authorized reference images. Use Add Next Door for each entry, then Done With Doors.",
"Add the available colors/finishes with correct names and reference images; use Add Next Color as necessary.",
"Review the draft to confirm every door/color corresponds to its actual material. Complete Create Catalog and verify it in Saved Catalogs.",
"Assign the saved catalog to the appropriate customer product account. Test its visible door and finish choices on the real customer link."],"catalog manual manufacturer door styles colors finishes builder add next saved create");
add("cab-pdf","cabinet","Extract a cabinet manufacturer PDF into a catalog","Use a manufacturer PDF to speed up catalog entry, then review the results.","Owner/catalog manager.","When you have a supplier catalog PDF you are authorized to use.","Products → Cabinet catalogs → PDF Extract.",[["cabinet-catalog","PDF Extract"]],[
"Use an authorized source PDF with the actual door/color information. Open PDF Extract and upload the intended document(s).",
"Choose Extract Uploaded PDFs and wait for completion. Review the extracted items against the original PDF.",
"Correct missing names, mismatched images, color labels and duplicates. Do not assume automatic extraction is perfectly accurate.",
"Add missing doors/finishes through the available builder fields. Save the catalog using the appropriate catalog creation controls.",
"Open Saved Catalogs, verify the entries and attach to the intended customer account; test actual selections in the visualizer."],"pdf extract manufacturer upload document supplier catalog auto extraction");
add("cab-ai","cabinet","Generate AI door references and descriptions","Improve the catalog references used for visualizing door and drawer styles.","Owner/catalog manager.","When a saved door catalog needs accurate AI reference information.","Products → Cabinet catalogs → Saved Catalogs.",[["cabinet-catalog","Cabinet catalogs"]],[
"Open the relevant saved catalog. Check the actual source reference images and style names before generating anything.",
"Use Generate AI References or Generate Door & Drawer Descriptions where applicable.",
"Inspect the generated material against the real door profile, including base and upper door/drawer details. Correct inaccurate references or descriptions.",
"Clear or regenerate individual incorrect descriptions only where appropriate, then save the reviewed catalog.",
"Test the affected door styles on a representative kitchen photo. Verify the selected style is respected as reasonably as possible."],"generate ai reference description door drawer catalog inaccurate doors base upper request","Generation/extraction may use paid AI resources. Preview results are not a guarantee of exact construction or color.");
add("cab-assign","cabinet","Assign cabinet catalogs, door styles and colors to a customer","Control which configured materials a customer can choose.","Owner.","When activating a customer or adjusting their material offerings.","Customers → cabinet profile → Manage branding / catalogs; Products → Cabinet admin.",[["customers","Cabinet customer profile"],["cabinet","Cabinet admin"],["cabinet-catalog","Saved catalogs"]],[
"Verify the saved catalog in Cabinet catalogs and inspect its actual doors and finishes.",
"Open the correct customer's cabinet account and locate the branding/catalog configuration.",
"Select the intended catalog(s) and customer-specific options available in the form. Save the customer configuration.",
"Open the customer's actual showroom and lead links to confirm the offered doors, colors and branding.",
"If the wrong catalog appears, verify the account key/link, saved selection and edition before changing the underlying catalog shared by other customers."],"assign cabinet catalog customer specific color doors select hide catalog branding");
add("cab-proposal","cabinet","Download a cabinet design or prepare a proposal","Use available visualizer output tools to share a consultation result.","Customer or salesperson.","After a preview is approved for discussion.","Cabinet showroom/sales edition; available output controls.",[["customers","Customer visualizer link"],["cabinet","Cabinet admin"]],[
"Generate and review the intended preview and confirm you have permission to share the customer's photo.",
"Use the available download or design packet controls to save the chosen output.",
"If the edition offers Generate proposal, open it and enter the actual company/contact and estimate details. Verify amounts, formatting and scope.",
"Review the complete file before sending. Mark a preview as illustrative and avoid representing it as an exact rendering, signed estimate or binding scope unless separately authorized.",
"If the proposal action fails, note the exact link/edition, button, error and browser. Preserve the original preview and report the issue."],"design packet export download proposal estimate contact number generated output");
add("floor-preview","floor","Create a floor coating preview from a customer's photo","Visualize the chosen coating system and material on a real floor.","Customer or salesperson.","During a floor coating sales demo or consultation.","Floor Coating Visualizer customer-facing edition.",[["customers","Find floor visualizer link"],["floor","Floor admin"]],[
"Open the correct customer's floor link. Upload a clear, authorized photo of the actual floor and confirm it appears.",
"Select the available coating system: flake, metallic, solid or quartz as configured for that customer.",
"Choose the offered base/undercoat, flake blend or pigment/material options for that system. Review the selected labels.",
"Generate the preview and compare it with the original photo, paying attention to floor coverage, coating type, color, pattern and unchanged surroundings.",
"Download or share the available output after review; explain that application, lighting, product and real material samples affect the final appearance."],"epoxy floor coating preview render garage upload photo generate metallic flakes quartz solid color");
add("floor-flakes","floor","Build a flake catalog: chip blends and base/undercoat colors","Create a saved material system for a floor coating customer.","Owner/catalog manager.","When adding new flake suppliers or custom material choices.","Products → Floor catalogs → Flake Systems.",[["floor-catalog","Floor catalog manager"],["floor","Floor admin"]],[
"Start a new blank catalog or open the intended existing catalog. Choose Flake Systems.",
"Enter actual base/undercoat colors, using names and authorized references that match the supplier. Add Next Base Color for each, then Done With Base Colors.",
"Enter flake blends with their correct names and images; use Add Next Flake Blend for the additional materials.",
"Review draft base colors and flake blends; Save Shared Catalog and confirm it in Saved Catalogs.",
"Assign the catalog to the intended floor customer and test that actual flake options and base choices appear in the customer's edition."],"flake chips blend base colors undercoat asphalt cosmos gravel buckskin chimney wrangler savannah durango");
add("floor-metallic","floor","Create metallic epoxy, solid color and quartz catalogs","Keep material types distinct instead of combining unrelated finishes.","Owner/catalog manager.","When offering metallic, solid or quartz coatings.","Products → Floor catalogs.",[["floor-catalog","Floor catalog manager"],["floor","Floor admin"]],[
"Open Floor Coating Catalog Manager and start a blank catalog or edit the intended saved catalog.",
"Choose Metallic Epoxy, Solid Color or Quartz, matching the actual offering. Do not add metallic pigments as if they were flake blends.",
"Enter the names, authorized material/reference images and relevant colors for the selected system. Use Add material to draft when offered.",
"Review the draft and save the shared catalog. Verify that the resulting saved entries are in the appropriate material type.",
"Assign the correct catalog/product options in the customer account and test the visualizer with a representative photo."],"metallic epoxy pigment pigments metallic swirl solid color quartz material catalog");
add("floor-controls","floor","Enable or hide coating systems for individual floor customers","Only show the coating types and catalogs a customer actually offers.","Owner.","During customer setup or when their material offerings change.","Customers → floor profile → Manage branding / catalogs; Products → Floor admin.",[["customers","Floor customer profile"],["floor","Floor admin"],["floor-catalog","Floor catalogs"]],[
"Review the customer's actual offerings: flake, metallic, solid, quartz or a subset.",
"Open the exact floor product account and its catalog/available coating configuration.",
"Select the intended catalog(s) and the product-type options exposed by the account controls. Remove unwanted choices using the available configuration, not by deleting shared materials globally.",
"Save and open the real showroom/lead edition in a private window. Check that unwanted system options are absent and required systems remain available.",
"If the wrong type or material remains visible, check the product account, selected catalog, enabled types and link/edition. Escalate if the controls do not match the actual page."],"toggle enable disable hide metallic flakes systems types per customer catalog selector");
add("floor-trouble","floor","Troubleshoot the wrong floor color, flake blend or undercoat","Identify configuration issues versus a generated preview mismatch.","Owner, salesperson or customer.","When a result doesn't reflect the selection.","Floor visualizer; Products → Floor catalogs / Floor admin.",[["floor-catalog","Floor catalogs"],["floor","Floor customer settings"],["health","System health"]],[
"Confirm the intended account and coating system on the customer's actual link.",
"Inspect the catalog: check the material name, reference image, base/undercoat setting and selected blend/pigment.",
"Reopen the customer's link, pick the intended values and verify the displayed selected state before generating.",
"Compare the output with the selected material and original photo. AI output can vary, so distinguish an incorrect selection state from an approximate rendering.",
"Capture screenshot, account, edition, selected values and time. Avoid repeating many paid generation requests before the issue is diagnosed."],"undercoat not showing wrong base color metallic flake image preview inaccurate bug");
add("catalog-shared","cabinet","Edit, assign or retire a saved shared catalog safely","Protect other customers who may use the same saved catalog.","Owner/catalog manager.","Whenever a material or catalog needs changes or removal.","Products → Cabinet catalogs or Floor catalogs → Saved Catalogs.",[["cabinet-catalog","Cabinet catalogs"],["floor-catalog","Floor catalogs"],["customers","Customer directory"]],[
"Identify the exact catalog, its product and which customers use it. Do not assume a saved catalog is private to one customer.",
"Open the catalog's edit controls. Correct individual approved material names, images or descriptions and save.",
"For a customer-specific change, use the customer's catalog assignment or a separate catalog rather than changing a shared catalog for everyone.",
"Test the affected customer links after saving. Confirm the expected options, and pay attention to both lead and showroom editions.",
"Before deleting a catalog, verify dependencies and retain necessary source information. Reassign dependent accounts first if required."],"shared catalog edit delete saved library customer specific assigned material manufacturer");
add("stripe","money","Connect and use the Stripe Payment Manager","Review real Stripe customer, charge, invoice and subscription information without granting billing write access.","Owner or authorized billing administrator.","During setup and regular payment reconciliation.","Finances → Stripe billing.",[["payments","Payment Manager"],["external:stripe","Stripe Dashboard"],["health","System health"]],[
"Open Payment Manager and review the current connection status. Connect only through the authorized read-access setup.",
"Use the provided instructions for a restricted Stripe key with the specified required read permissions. Keep credentials in approved secure server configuration, not browser code, email or this manual.",
"Refresh the Payment Manager and verify that the expected Stripe account, customers, charges, invoices and subscriptions load.",
"Choose the appropriate month/filter and inspect actual payments, invoices and subscription statuses. Compare against the correct KPM product account.",
"Use Open Stripe to make authorized billing changes directly in Stripe. KPM's Payment Manager is read-only."],"stripe billing connect restricted API key payments invoices charges subscriptions setup read-only");
add("payment","money","Record a confirmed customer payment exactly once","Link an actual received payment to the correct product account and commission ledger.","Owner.","After verifying a real customer payment.","Customers → profile → Record confirmed payment; Sales → Team payment confirmation.",[["payments","Verify Stripe payment"],["customers","Record confirmed payment"],["sales-commissions","Commissions"]],[
"Confirm the actual received payment and its unique invoice/payment reference. Do not treat an open or failed invoice as received money.",
"Find the correct product customer account and representative. Check whether that payment reference is already recorded.",
"Open Record confirmed payment (or the sales owner payment confirmation form). Select the right account, enter the actual amount and unique reference.",
"Confirm the entry and verify the ledger result. Do not retry as a new payment if a request is uncertain; check existing records first.",
"Review the resulting commission for accuracy under the agreed terms and reconcile adjustments separately."],"record payment confirm received amount unique invoice ID stripe commissions sold");
add("commission","money","Review first-payment and recurring commission calculations","Understand what the CRM calculates from recorded received payments.","Owner; rep reviews their earned entries.","After payments and before paying commissions.","Finances → Commissions; Sales → Team.",[["sales-commissions","Commission ledger"],["sales-team","Representative rates"],["payments","Actual payments"]],[
"Confirm the representative's applicable agreement and assigned initial/recurring rates. Check the relevant product/customer ownership.",
"Review actual recorded payment and its first-payment or recurring classification. Multiply the applicable received amount by the assigned rate as appropriate. Company package changes update the quoted monthly price, not anyone’s agreed commission percentages. The calculator uses the rep’s assigned rates on the monthly subscription only; setup fees, taxes and discounts are excluded. The actual ledger uses the owner-confirmed received amount and applicable first-payment or recurring rate. Check the signed agreement for setup-fee treatment, custom tiers, annual terms and adjustments.",
"Check the period, representative and ledger amounts, distinguishing estimated/projected revenue from actual recorded payments.",
"Reconcile custom tiers, annual payment treatment, refunds, wage obligations and post-termination rights with the applicable signed agreement outside automatic flat-rate calculation as needed.",
"Resolve incorrect records with documented adjustments and preserve history. Never create a duplicate payment just to change commission."],"first recurring initial commission 50% 20% 10% rates calculate tiers annual earnings payout","The signed agreement can specify terms beyond the automated flat-rate commission ledger. This guide does not determine employment classification, wage compliance or individual contractual rights.");
add("commission-pay","money","Reconcile and pay representative commissions","Verify the ledger against real receipts and individualized terms before paying.","Owner or authorized payroll/accounting administrator.","On the approved pay schedule.","Finances → Commissions; Sales → Performance.",[["sales-commissions","Commissions"],["sales-performance","Performance"],["payments","Payment Manager"]],[
"Choose the relevant representative and period. Review all confirmed payment/commission records, not only the dashboard total.",
"Compare collected Stripe payments or other verified receipts with the recorded payment IDs. Investigate missing or duplicate entries.",
"Check the actual agreement's pay dates, earned conditions, tiers and special terms. Reconcile any calculation that the CRM does not implement automatically.",
"Make the authorized actual payment using your approved payroll/payment process; use ledger payment-status controls only if available and appropriate.",
"Retain payment evidence and reconciliation notes. Confirm the representative can see accurate applicable earnings."],"commission pay payout pay commissions payday payroll paid mark commission paid payout reconcile employee earnings");
add("analytics","money","Understand dashboard analytics, revenue and profitability","Distinguish subscriptions, forecast revenue, actual collections and expenses.","Owner.","When planning revenue or reviewing business performance.","Dashboard → Analytics; Finances → Profitability.",[["analytics","Business analytics"],["payments","Stripe actual billing"],["sales-commissions","Commission records"]],[
"Choose the available reporting period and understand what the displayed metrics count.",
"Remember that a business subscribing to both visualizers may count as two product subscriptions.",
"Compare subscription or projected revenue separately from actual successful Stripe charges/invoices and recorded receipts.",
"Review commission and expense/cost assumptions shown in profitability calculations. Treat projections as estimates, not cash in the bank.",
"Investigate unexpected totals using product/customer records and confirmed payments. Do not add artificial records to make a summary match."],"revenue calculator MRR ARR profit costs AI expense projected recurring revenue business analytics how much money did i make money earned income business revenue");
add("billing-change","money","Change Stripe billing, issue a refund or investigate failed payment","Manage actual financial transactions in Stripe and keep KPM access synchronized.","Authorized owner/billing admin.","When a customer changes subscription or a payment fails.","Finances → Stripe billing → Open Stripe.",[["payments","Payment Manager"],["external:stripe","Stripe Dashboard"],["customers","Customer access"]],[
"Locate the exact Stripe customer and subscription using the correct business, invoice and product record.",
"Review current payment, invoice, subscription and cancellation/refund terms; verify authority before changing billing.",
"Open Stripe to manage the actual subscription, payment recovery, refund or billing action. The KPM billing screen cannot make those changes.",
"Verify the result in Stripe and refresh KPM's read-only payment display. Update authorized product access separately if needed.",
"Reconcile applicable recorded payments and commissions, preserving audit history and actual payment/refund references."],"refund failed declined delinquent chargeback billing card change subscription pause cancel Stripe");
add("communications","workspace","Assign business email and phone to an individual representative","Keep communications linked to the actual rep and their own Google account.","Owner.","During onboarding, after a number change or when fixing assigned contact info.","Workspace → Communication accounts.",[["communication-accounts","Communication accounts"],["sales-team","Team"],["rep-invitations","Invitations"]],[
"Select the correct representative. Review their assigned business email and Voice phone number.",
"Enter or update the intended assignments and save. These fields identify which communications belong to that rep in KPM.",
"Verify the actual Google account and Workspace/Voice licensing status using the available read-only check.",
"Complete outstanding provisioning or number assignment in Google Admin. A saved email or phone number in KPM alone does not create a Google account or assign a Google Voice number.",
"Have the rep sign in to the appropriate Google apps and verify calling/emailing from their assigned account. Log CRM communications as required."],"assign business email phone google voice number each rep account communication tied salesperson");
add("google-provision","workspace","Connect Google account creation and automatic Voice licensing","Authorize KPM's server-side provisioning for approved rep onboarding.","Owner and authorized Google Workspace administrator.","During integration setup or before using automatic provisioning.","Sales → Invitations → Google account provisioning; Workspace → Communication accounts.",[["rep-invitations","Google provisioning"],["communication-accounts","Verify assigned accounts"],["external:google-admin","Google Admin console"]],[
"Review Google provisioning connection status and confirm you are working in the correct KPM Google Workspace/Cloud project.",
"Use the configured Google provisioning authorization flow with the authorized Workspace administrator. Required services include the Admin SDK and Enterprise License Manager API; authorized OAuth setup must match the actual server callback configuration.",
"Do not put Google client secrets, tokens or admin passwords into notes or public pages. Check scopes/authorization and existing Workspace and Voice subscription/license availability.",
"On a new invitation, select only the desired account creation and available paid license options. Review authorization and possible license charges before sending.",
"After completion, refresh provisioning results and verify each actual account and license. If the email already exists, use the existing account verification workflow instead.",
"Google Voice number selection, location/emergency service details and actual number assignment may still need to be completed in Google Admin."],"automatic google account creation license licensing pending integration OAuth Admin SDK API enterprise license manager callback client Cloud console","Provisioning is separate from ordinary Gmail/Drive access. A license is not itself an assigned telephone number.");
add("google-existing","workspace","Check an existing Google account and Workspace or Voice license","Match existing accounts without deleting or recreating them.","Owner / Google Workspace administrator.","When onboarding an existing Google user.","Workspace → Communication accounts; Sales → Invitations.",[["communication-accounts","Verify Google account"],["rep-invitations","Onboarding"],["external:google-admin","Google Admin console"]],[
"Open the representative assignment and confirm the exact existing business email.",
"Use the available Google account verification action. Review the actual account state, Gmail/Workspace subscription and Voice license result.",
"If the account already exists, do not request creation for the same address again. Confirm the existing account during onboarding.",
"Use Google Admin to resolve a missing license or suspended account, if authorized; review billing before assigning a paid license.",
"Refresh KPM's verification status and test the rep's actual Google login and calling/email access separately."],"existing google unassigned voice starter not assigned workspace starter gmail ready license status");
add("voice","workspace","Set up Google Voice, assign a number and prepare a rep to call","Complete actual Google Voice setup after provisioning or license purchase.","Owner/Google administrator and representative.","Before the representative starts business calls.","Workspace → Google Voice; Google Admin → Voice administration.",[["voice","Google Voice"],["communication-accounts","Communication accounts"],["external:google-admin","Google Admin console"]],[
"Verify the organization's Google Voice subscription/billing and that the intended account has the required paid license. Voice service being ON for everyone does not itself assign a license or phone number.",
"Use Google Admin's available Voice number assignment/location/emergency setup tools for the intended user. Complete any required verification.",
"Confirm the actual assigned number and save the matching number in KPM Communication accounts.",
"Have the rep sign in to Google Voice with their own assigned work account, complete app permissions and make an authorized test call.",
"If payment verification or number assignment is pending, wait for the provider's result and avoid buying duplicate subscriptions or assigning unrelated numbers."],"google voice starter phone line payment verification subscription number assignment emergency address calling purchase");
add("voice-ios","workspace","Set up Google Voice and Gmail on an iPhone or Android","Get an assigned representative ready to use business communication apps.","Representative; owner verifies provisioned accounts.","After getting the work Google account and Voice assignment.","Phone app store; Workspace → Communication accounts for owner verification.",[["communication-accounts","Verify rep account"],["voice","Google Voice"],["external:google-admin","Google Admin console"]],[
"Download the official Gmail and Google Voice apps from the phone's trusted app store.",
"Sign in with the assigned business Google email and private password. Complete the Google sign-in/password change or verification prompts.",
"In Gmail, select the work account and send a test email to the owner; verify receipt and reply.",
"In Voice, choose the assigned work account, grant needed microphone/notification permissions and verify that the correct assigned number is displayed.",
"Make an authorized test call and receive a return call. If no number appears, have the owner verify license and number assignment in Google Admin; do not use the owner's password."],"iphone ios android download app phone setup call gmail account");
add("old-number","workspace","Keep an existing business number or move it to Google Voice","Plan number continuity without losing the number advertised on your website.","Owner/authorized Google account administrator.","Before changing the existing KPM public number.","Google Voice and Google Admin; Workspace → Communication accounts.",[["voice","Google Voice"],["external:google-admin","Google Admin console"],["communication-accounts","Rep phone assignment"]],[
"Identify which Google account and provider currently own the existing number and where that number is advertised.",
"Verify the provider's supported transfer or port options for the current and target account types. Personal Google Voice and managed Workspace Voice may differ.",
"Before any transfer, check eligibility, ownership, billing, voicemail/call history and required verification with the provider. Do not cancel the existing number while a transfer is pending.",
"After the number is successfully assigned to the intended account, verify inbound and outbound calls and update KPM's communication assignment.",
"If keeping a single line temporarily, use an authorized account/number arrangement and do not share permanent account credentials."],"port transfer existing phone number personal voice one line website number");
add("workspace-connect","workspace","Connect Gmail and Google Drive to the KPM Workspace","Authorize owner email and file tools separately from rep provisioning.","Owner with authorized Google account.","During Workspace setup or when connection expires.","Workspace → Email / Drive / Google tools.",[["google","Google tools"],["gmail","Email"],["drive","Drive"]],[
"Open the Workspace Google tools/connection area and check whether email and Drive are connected.",
"Choose Connect email & Drive and authorize the intended business Google account. Review access requested by the authorization flow.",
"Return to KPM and refresh the connection state. Confirm the account shown is the intended work account.",
"Open Email and Drive and verify available inbox/file access on that account.",
"If authorization is missing, expired or attached to the wrong account, disconnect the workspace access as appropriate and reconnect the intended account. This does not replace provisioning authorization or Google Admin licensing."],"OAuth connect workspace Gmail Drive google tools consent authorization account disconnect");
add("gmail","workspace","Send, search, reply to and troubleshoot business email","Use connected Gmail tools or the actual work Gmail account.","Owner; reps use their assigned work account.","For business correspondence and testing.","Workspace → Email.",[["gmail","Business email"],["google","Connection tools"],["external:google-admin","Google Admin console"]],[
"Open Email and confirm the connected business account. If needed connect it through Google tools.",
"Use Inbox or Sent mail; search for the relevant message by known sender or subject.",
"Use Compose email for a new message, or open the existing conversation to reply/forward. Confirm recipients and attachments before sending.",
"Verify the actual sent message and allow time for delivery. Send an authorized test email and have the recipient reply if troubleshooting.",
"For spam or missing messages, follow the email delivery guide. Record CRM outreach separately; do not assume every Gmail message becomes a CRM activity."],"Gmail inbox email send compose reply forward search sent missing message");
add("mail-delivery","workspace","Email going to spam, domain setup, SPF and DKIM","Check whether mail is configured and authenticated for the actual business domain.","Owner/authorized Google Workspace and DNS administrator.","After domain setup or whenever sent mail goes to spam.","Google Admin → Domains and Gmail authentication; domain provider DNS.",[["external:google-admin","Google Admin console"],["gmail","Test email"],["health","System health"]],[
"Open Google Admin's domain/email setup status for the affected business domain and review verification, Gmail activation and email authentication warnings.",
"Compare the current DNS records at the actual domain host with Google's domain-specific instructions. Preserve other required mail senders and website records.",
"Review SPF and DKIM status; avoid duplicate SPF records and do not regenerate an active DKIM selector casually. Follow the actual Google and DNS provider prompts for corrections.",
"Once records are saved, allow provider propagation time and verify authentication again. Use Start authentication only when the required DKIM record is present; Stop authentication is not a step to complete successful setup.",
"Send a new test message and inspect delivery and authentication results. Successful activation/authentication helps deliverability but does not guarantee inbox placement."],"spam junk MX SPF DKIM DMARC DNS webador verify domain activate Gmail propagation email delivery");
add("drive","workspace","Browse company Google Drive files and folders","Find work documents from KPM without confusing Drive with contract records.","Owner/authorized work account.","When locating or organizing shared files.","Workspace → Drive.",[["drive","Google Drive"],["google","Google tools"],["documents","Contracts"]],[
"Verify the connected Google account under Google tools and open Drive.",
"Browse the available folders or use Search all to find the intended file. Confirm file name and folder before opening.",
"Use the available open/download or new-folder actions to manage authorized business files.",
"Use Contracts for the KPM document templates and account-linked signed PDF records. A Drive file alone is not necessarily attached to a customer account.",
"If a file cannot be found, check Google account, permissions and connection rather than assuming it was deleted."],"google drive search files download folder documents browse company files");
add("contracts","docs","Find and use legal document and contract templates","Open the correct KPM contract or policy for a customer or representative.","Owner.","During onboarding, customer contracting or policy review.","Workspace → Contracts.",[["documents","Documents & contracts"],["rep-invitations","Representative agreement invitation"]],[
"Open Contracts and identify the intended document template by name and purpose.",
"Use Open / Fill / Print or the available PDF preview to review the actual current text and form fields.",
"Fill the required fields using the verified customer or representative details; do not use another person's filled document.",
"Use the representative invitation workflow for a personalized rep agreement and signature rather than sending an empty template.",
"Arrange the required review/signature process and archive the signed document to the appropriate account record. Confirm the saved version."],"legal PDF terms service privacy photo policy subscription cancellation compensation agreement contract template docusign fill print");
add("template-upload","docs","Replace a contract template or restore a previous PDF","Keep controlled template versions instead of overwriting signed account records.","Owner.","When an approved template changes.","Workspace → Contracts → template management.",[["documents","Contract templates"]],[
"Confirm the revised PDF is the approved template, not an already signed customer's document.",
"Open the intended template and use Replace PDF or Upload selected PDFs as appropriate. Observe the template upload size limit shown (1 MB in the current form).",
"Preview the resulting template and verify its title, pages and form fields.",
"Use Restore previous only when you intend to revert the template. Verify the version after restoring.",
"Do not assume replacing a template changes an agreement already signed. Preserve signed account documents independently."],"replace restore previous upload PDF template version size limit 1MB");
add("signed-docs","docs","Attach and find a signed customer or representative agreement","Keep a signed copy connected to the correct account.","Owner; representative signs their own agreement.","After signature or whenever retrieving a signed record.","Customers → profile → Open / attach signed PDFs; Sales → Team → Documents.",[["customers","Customer document records"],["sales-team","Representative documents"],["documents","Document workspace"]],[
"Identify the exact customer product account or representative and the completed signed PDF.",
"Open the matching account/profile document controls and upload the signed record. Follow the account upload limit shown (2 MB in current form).",
"Check the document label and account identity before confirming. Never attach one person's private contract to another account.",
"Open the stored PDF to verify the right name, signature, pages and dates are present. For onboarded reps, check the generated signed agreement.",
"Keep access restricted and retrieve signed records through the account's document list or Browse saved account documents."],"signed PDF archive upload attach account legal contract signature 2MB storage retrieve");
add("docs-drive","docs","Connect document storage to Google Drive or migrate PDFs","Manage the separate document-storage connection and confirm migrated files.","Owner.","When enabling Drive-backed documents or organizing existing files.","Workspace → Contracts → Google Drive connection.",[["documents","Document storage"],["drive","Drive"]],[
"Review the document storage connection and locate Connect Google Drive. Select the authorized company Drive account.",
"Verify that the document workspace reports the intended connected account; this authorization may be separate from ordinary email/Drive tools.",
"If moving existing PDFs, use Move existing PDFs to Drive and review what will be migrated before starting.",
"Check migration progress and results. Spot-check both templates and signed account PDFs by opening them after migration.",
"Investigate any failed files before retrying; do not delete source copies or break account links while migration is uncertain."],"archive migration move PDFs to Drive documents storage connect google drive document integration");
add("photo-privacy","docs","Handle uploaded photos, AI previews and customer materials responsibly","Know the appropriate workflow for photo authorization and document references.","Owner, rep and visualizer users.","Before uploading, sharing or retaining photos/materials.","Workspace → Contracts; customer-facing visualizer.",[["documents","Policies and agreements"],["customers","Customer profile"]],[
"Use the actual current KPM privacy/uploaded-photo policy and customer agreement; do not invent guarantees about retention, privacy or image accuracy.",
"Use photos and catalog images the customer or company is authorized to provide. Avoid uploading irrelevant personal/sensitive information.",
"Explain the purpose of an AI visualization and that it can differ from final material, lighting or installation results.",
"Share generated output only with appropriate authorization. Keep customer account links and documents within approved access.",
"Escalate a request for deletion, access, privacy rights or policy interpretation to the owner and applicable professional review."],"privacy photo upload consent AI disclaimer terms retention image copyright legal");
add("settings","support","Manage owner settings, notifications and quick links","Find general administration controls without changing product or rep records accidentally.","Owner.","When changing settings or checking service links.","Settings → Settings / System health / Activity; Workspace → Quick links.",[["settings","Settings"],["activity","Activity & notifications"],["links","Quick links"],["health","System health"]],[
"Open Settings for owner administration and inspect the controls actually available.",
"Use Notifications or Activity to review recent alerts and business events. Check details and time before taking action.",
"Use Quick links to open approved technical/business services rather than searching for old private URLs.",
"Run System health after an integration or configuration change and investigate failed checks.",
"Keep owner login, service credentials and domain settings restricted to authorized administrators. Do not change unrelated settings while troubleshooting one customer."],"settings menu system activity notifications technical links configuration password owner");
add("health","support","Run System health and diagnose an integration issue","Find which checks report a problem and what still needs direct verification.","Owner.","After setup/deployment, or when customer and sales data seem inconsistent.","Settings → System health.",[["health","Run checks"],["activity","Activity"],["links","Technical links"]],[
"Open System health and choose Run checks. Wait until checks complete; review successful, failed and incomplete results.",
"Identify the failing service and compare the stated details with the relevant customer or sales record.",
"Use the screen's Not included in this check section to understand what is not verified automatically.",
"Open the appropriate product, billing or Workspace screen to perform a direct check. Check recent Activity for related status messages.",
"Record the exact error, product, account, time and recent changes for support. Re-run health after a targeted correction."],"system health run checks troubleshoot API connected integration status sync failure diagnostic");
add("sync","support","Customer, demo or sales information is missing or not synchronized","Trace mismatched records instead of creating duplicates.","Owner.","When the sales and product views show different information.","Customers; Sales → CRM workspace; Settings → System health.",[["customers","Customer directory"],["sales-crm","CRM workspace"],["health","System health"],["activity","Activity"]],[
"Identify the exact business, product, representative and intended account. Check that you are not looking at another similarly named company.",
"Refresh the directory and the relevant sales/product screen. Confirm correct filters and date periods.",
"Review pending approvals, demo expiration or payment state as appropriate; a pending action may not be active yet.",
"Run System health and inspect recent related Activity. Compare the actual product account with its associated sales record.",
"Do not create a second customer, payment or PIN just to force a refresh. Document the mismatch and resolve the underlying link or status."],"sync missing customer record not showing wrong representative both visualizers delayed duplicate pending");
add("login","support","Cannot sign in to the admin, rep portal or Google account","Identify which login is failing before changing credentials.","Owner or representative.","Whenever an account is locked out or a login fails.","KPM Admin; sales.kpmvisuals.com; Google sign-in.",[["sales-team","Rep accounts"],["external:sales","Sales rep portal"],["external:google-admin","Google Admin console"]],[
"Confirm the URL and account type: KPM owner admin, KPM representative portal or Google's business account are separate.",
"Check for an expired invitation, suspended or blocked representative, incorrect username, Google license or account verification.",
"Use the authorized account recovery/reset process for that specific system. Never share the owner's credentials with a representative.",
"Try a private browser window and confirm the intended account is selected. Do not delete an account simply because it cannot sign in.",
"If the login still fails, report the exact screen, error and time without including passwords or sensitive codes."],"login password locked invalid unauthorized blocked account 401 403 sign in");
add("visualizer-error","support","Visualizer will not load, upload, generate or download","Isolate access, upload, quota and rendering failures.","Owner or visualizer user.","When a customer reports a broken visualization.","Customer profile → Visualizer access; Settings → System health.",[["customers","Customer access & usage"],["cabinet","Cabinet admin"],["floor","Floor admin"],["health","System health"]],[
"Identify the correct product, customer, edition and generated link; check whether access is active or the demo has expired.",
"Open the customer link in a private window. Verify the upload control, allowed file type/size and phone/browser permissions.",
"Check displayed preview allowance and purchased credits; review selected materials and catalog configuration.",
"If generation fails, capture the exact error once, time, selected materials and whether an output or usage entry appeared. Do not repeatedly generate paid previews.",
"Check health and recent activity. If upload/generation works but download fails, check browser download permissions and document the exact output control."],"not working failed loading stuck generating preview error upload download timeout unusable image request AI credits");
add("layout","support","Page cut off, tiny scrolling area, mobile or iframe display problem","Fix viewability and distinguish browser/host embedding issues from the app.","Owner or viewer.","When buttons or tables cannot be reached.","Affected customer page or KPM admin; product access links.",[["customers","Customer links"],["links","Quick links"]],[
"Identify whether the issue is the main KPM screen, embedded sales/product administration, or a customer's public visualizer.",
"Open the original page directly using Open in new tab where offered. Test at normal browser zoom and confirm controls are accessible.",
"On mobile, rotate if useful, scroll the intended panel and inspect horizontal tables; try the original link outside an embedded parent page.",
"If the original is fine but the website iframe is clipped, inspect the current embed block and its supported dimensions rather than changing customer account settings.",
"Capture the actual screen, viewport/browser and direct versus embed behavior so support can reproduce it."],"scroll too small zoom mobile iphone responsive cut off double scroll horizontal iframe page layout");
add("catalog-error","support","Catalog options missing, wrong customer branding or old settings showing","Verify the actual customer configuration and current version.","Owner.","After catalog or branding changes, or when a customer sees wrong choices.","Customer profile; Products → relevant catalog manager.",[["customers","Customer directory"],["cabinet-catalog","Cabinet catalogs"],["floor-catalog","Floor catalogs"]],[
"Confirm the full customer-facing link is from the intended account and edition. Open it privately to rule out old session data.",
"Verify the account's saved catalog, logo and enabled material settings in the correct product admin.",
"Open the saved catalog itself and inspect the expected materials, names, images and descriptions.",
"Save any intended correction, refresh the customer link and compare lead versus showroom editions. Do not change shared catalogs to fix one account unless that is desired.",
"If still wrong, collect account/product, intended and actual options, link context without sensitive keys, and screenshots for support."],"old catalog missing colors wrong branding logo cache outdated materials wrong door wrong coating");
add("deployment","support","Check production links, deployment and domains","Find authoritative service links without confusing preview builds and production.","Owner or authorized technical administrator.","After a release or when a domain or production page fails.","Workspace → Quick links / Settings → Technical links.",[["links","Technical links"],["health","System health"],["external:vercel","Vercel"],["external:github","GitHub"]],[
"Use the actual KPM production domain and generated customer links for normal use; temporary preview links can expire or require authorization.",
"Find the correct product/admin/sales project in the relevant hosting service and review its current deployment status and domain mapping.",
"Confirm a deployed change belongs to the expected project and branch; inspect errors before changing DNS or deploying another random build.",
"Open the production page and test the precise affected feature and intended customer edition.",
"Do not expose environment variables, protected preview bypass links or passwords. Record deployment identifier, time and issue for authorized support."],"vercel github domain DNS deployment production staging preview alias release server hosting");
add("report","support","Report a problem so it can actually be fixed","Collect the details needed to reproduce a KPM issue without leaking credentials.","Anyone experiencing a problem; owner handles escalation.","When the manual and normal recovery steps do not resolve an issue.","Settings → Activity / System health; affected screen.",[["health","System health"],["activity","Activity"],["links","Quick links"]],[
"Identify what you were trying to do, which product, whether you are an owner or rep, and the exact screen/button involved.",
"Record the time, device/browser, expected result and actual error. Include a clear screenshot without passwords, API keys or private information.",
"State whether the issue happened on the production customer link, embedded page, rep portal or owner page.",
"Check account/plan/demo status and run relevant health checks where authorized. Don't make repeated paid requests or duplicate payment/customer records to test.",
"Give the owner or authorized technical support the reproducible steps and results. Verify the affected workflow after correction."],"help support error bug report contact issue troubleshoot not found broken");
add("current-packages","customers","Current packages, monthly prices, setup fees and Stripe checkout","Compare all current Cabinet and Floor plans, access, included usage and one-time setup costs.","Owner and sales representatives; owner verifies payment and activation.","Before quoting, onboarding, approval, or an approved plan change.","Sales → rep portal → Resources; Customers → Pending approvals; Finances → Stripe billing.",[["external:packages","Current packages"],["external:payment","Payment page"],["onboarding","Pending approvals"],["payments","Stripe billing"],["customers","Customer profiles"]],[
"For new subscriptions to either product: Showroom & Sales — $149/month, 50 previews, showroom/sales edition only; Lead Generation — $199/month, 100 previews, website lead edition only; Complete Package — $299/month, 250 shared previews across both editions of that product. One-time setup: Cabinet $225; Floor Coating $299. Every package includes a branded Customer Portal, configured catalogs and support; homeowner lead inbox and alerts are for Lead Generation and Complete. Cabinet and Floor have separate subscriptions and balances.",
"Starter, Professional, Premium and other historical plan names are not new-sale options. Existing customers retain their signed pricing, access and preview allowance until the owner approves an explicit change; never reprice or migrate them automatically.",
"Ask which workflow the business actually needs: in-person consultations, website inquiries, or both. The new sale form selects the corresponding edition and included limit automatically; verify the read-only values.",
"Use https://www.kpmvisuals.com/packages or https://www.kpmvisuals.com/payment. Select the exact product and package, verify the monthly amount, open Continue to Stripe, and use the separate Pay Setup Fee checkout for that product. If any amount or product is wrong, stop and ask the owner. The owner verifies both actual payments and signed terms before activation or commission recording.",
"Check paid subscription, setup payment, signed agreement and correct company/product. Approve once, configure catalogs, branding and authorized editions, and confirm the customer's own portal invitation and permanent login.",
"If the owner authorizes changes to an existing contract, verify the replacement signed terms and actual Stripe subscription independently. Additional purchased packs are separate from the included monthly quota."],"how much does it cost pricing prices price list packages monthly subscription setup fee cabinet setup floor setup 225 299 149 199 complete package lead generation showroom sales subscription comparison old plans stripe checkout payment link");
const externals={
"external:packages":{name:"Current packages",url:"https://www.kpmvisuals.com/packages"},
"external:payment":{name:"Payment page",url:"https://www.kpmvisuals.com/payment"},
"external:sales":{name:"Sales rep portal",url:"https://sales.kpmvisuals.com/"},
"external:google-admin":{name:"Google Admin",url:"https://admin.google.com/"},
"external:stripe":{name:"Stripe Dashboard",url:"https://dashboard.stripe.com/"},
"external:vercel":{name:"Vercel",url:"https://vercel.com/dashboard"},
"external:github":{name:"GitHub",url:"https://github.com/"}
};
const routes={overview:"Dashboard → Overview",analytics:"Dashboard → Analytics",customers:"Customers → All customers",onboarding:"Customers → Pending approvals",sales:"Sales → Overview","sales-crm":"Sales → CRM workspace","sales-pipeline":"Sales → Prospects","sales-team":"Sales → Team","rep-invitations":"Sales → Invitations","sales-performance":"Sales → Performance",demos:"Sales → Demos","sales-qa":"Sales → Sales Q&A","sales-commissions":"Finances → Commissions",payments:"Finances → Stripe billing",products:"Products → Overview","cabinet-catalog":"Products → Cabinet catalogs","floor-catalog":"Products → Floor catalogs",cabinet:"Products → Cabinet admin",floor:"Products → Floor admin","cabinet-demo":"Products → Cabinet PINs","floor-demo":"Products → Floor PINs","workspace-home":"Workspace → Overview","communication-accounts":"Workspace → Communication accounts",gmail:"Workspace → Email",voice:"Workspace → Google Voice",drive:"Workspace → Drive",documents:"Workspace → Contracts",google:"Workspace → Google tools",links:"Workspace → Quick links",settings:"Settings → Settings",health:"Settings → System health",activity:"Settings → Activity"};
root.KPMHelpContent={categories,articles,externals,routes};
})(typeof window==="undefined"?globalThis:window);

