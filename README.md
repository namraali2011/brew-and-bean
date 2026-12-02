Brew & Bean ☕
Your Everyday Ritual
Full-Stack Dynamic Website — Project 1: Restaurant Website

Brew & Bean is a responsive café website and restaurant management system developed using Next.js, NeonDB and Better Auth. It combines a public digital menu, authenticated customer ordering, table reservations and a protected management console. The application uses persistent relational data and server-side authorization to separate customer, staff and Super Admin responsibilities.

Live website: brew-and-bean-roan.vercel.app
Core assignment functionality
Public storefront
- Browse the café menu without creating an account or signing in.
- View menu item names, descriptions, categories and prices.
- Navigate the responsive storefront and access customer registration, sign-in and the administrative login portal.
Customer authentication and ordering
- Register, sign in and sign out using Better Auth email/password authentication.
- Maintain authenticated sessions across page refreshes.
- Add menu items to the customer cart, change quantities, remove items and review the order total.
- Submit orders through authenticated checkout with an eligible table reservation.
- Receive confirmation after placing an order.
- Store orders and their associated items, quantities, purchase prices, customer identity and status in NeonDB.
- View personal order history and cancel eligible pending orders.
- Restrict access to customer-specific orders using server-side identity and ownership checks.
Super Admin dashboard
- Access a protected management console through the dedicated administrative login portal.
- Create, view, update and delete menu items, including their names, descriptions and prices.
- View incoming orders with customer information, ordered items, quantities, totals, dates and status.
- Confirm, complete and cancel eligible orders, with status changes persisted in NeonDB.
- Restrict administrative pages and API operations to authorized accounts.
Bonus challenge — Staff roles and permissions
Brew & Bean extends the assignment's optional waiter role through a dedicated staff management and role-based authorization system.
- Separate staff sign-in and order-management workspace.
- Super Admin management of staff accounts, roles and assigned permissions.
- Staff permissions for viewing, confirming, completing and cancelling orders.
- A waiter-style role can be restricted to viewing and completing orders only.
- Staff cannot access Super Admin menu management, customer management or configuration functions.
- Inactive staff accounts are denied protected access.
- Server-side permission checks enforce allowed actions independently of the interface.
Additional implemented features
Table reservations and advance ordering
Customers can select an available table, choose a reservation date and time, specify their party size and manage their personal bookings. Food orders can be linked to a selected reservation, enabling customers to order in advance.
- Table capacity and availability validation.
- 90-minute booking duration and advance-booking limits.
- Customer reservation history and cancellation of eligible bookings.
- Super Admin reservation management.
- Protection against cancelling a booking with active linked food orders.
- Reservation-linked order completion becomes available 30 minutes before the confirmed booking time.
Order lifecycle and audit history
Orders follow the lifecycle pending → confirmed → completed, with cancellation available from eligible states. The application validates status transitions, requires cancellation reasons for administrative cancellations and records order-status changes with the responsible account and timestamp.
Customer membership and loyalty management
Customer membership is separated from staff authorization. Newly registered customers receive the Regular Customer role. The Super Admin can assign Loyalty Member status through the customer management dashboard.
- Customer directory with search, membership filters and account statistics.
- Membership upgrades and downgrades managed by the Super Admin.
- Dedicated customer rewards page with role-specific content.
- Authorized access to personal reward balances, lifetime points statistics and transaction history.
- Configurable loyalty programme settings, including activation, spending thresholds, point values and redemption limits.
- Interactive rewards calculator in the Super Admin configuration interface.
- Preservation of existing balances when membership is downgraded or the programme is paused.
Account security and usability
- Case-insensitive email input through trimming and lowercase normalization; passwords remain case-sensitive.
- Password visibility controls and registration confirmation validation.
- Stronger password requirements for staff account creation.
- Separate customer, staff and Super Admin login flows with account-type verification.
- Server-side session checks, role checks, request validation and user-specific data access.
- Responsive navigation, cart controls, membership links and clear feedback for successful or invalid operations.
Forgot password and account recovery
Customer password recovery is implemented using Better Auth and Resend. Customers can request a password reset through the Forgot Password? link on the customer login page. The system sends an expiring reset link, allows the customer to set a new password and invalidates existing sessions after a successful reset. Recovery is restricted to customer accounts rather than staff or Super Admin accounts.

Email delivery configuration: The project uses Resend's testing sender (onboarding@resend.dev). In this configuration, reset emails can only be delivered to the email address registered with the Resend account. The password recovery flow was successfully demonstrated with that permitted recipient. Delivery to other customer addresses requires a verified sending domain and an authorized sender address. The Vercel-provided vercel.app subdomain is not a DNS domain controlled by the project owner, so it cannot be used to complete the required sender-domain verification. This restriction concerns email delivery configuration, not the customer password-reset workflow itself. Email service integration is an additional feature beyond the core assignment requirements.
Technology stack
Technology	Purpose
Next.js App Router	Application pages, routing and server-side API handlers
React	Interactive user interfaces
TypeScript	Typed application logic
Tailwind CSS	Responsive café and dashboard styling
NeonDB (PostgreSQL)	Persistent relational application data
Neon serverless driver	Parameterized database queries
Drizzle ORM	Better Auth database adapter integration
Better Auth	Authentication and session management
Zod	Request validation
Lucide React	Interface icons
Resend	Customer password recovery emails
Vercel	Application hosting


Roles and access control
Capability	Guest	Regular Customer	Loyalty Member	Staff	Super Admin
Browse public menu	Yes	Yes	Yes	Yes	Yes
Place customer orders and reservations	No	Yes	Yes	No	No
View own orders and reservations	No	Yes	Yes	No	No
View personal loyalty balance and history	No	No	Yes	No	No
View incoming orders	No	No	No	Assigned permission	Yes
Update order status	No	No	No	Assigned permission	Yes
Manage menu items	No	No	No	No	Yes
Manage staff and customer membership	No	No	No	No	Yes
Configure loyalty programme	No	No	No	No	Yes


The application validates the authenticated account on the server before protected operations. Staff permissions are assigned independently of customer membership. Customer records are scoped to the authenticated user's identity.
Application routes
Route	Description
/	Public storefront and menu
/register	Customer registration
/login	Customer sign-in
/forgot-password	Request password reset
/reset-password	Set a new customer password
/orders	Personal order history
/reservations	Table reservations
/rewards	Customer membership and rewards dashboard
/admin/login	Administrative login portal
/admin	Super Admin dashboard
/admin/menu	Menu management
/admin/orders	Incoming order management
/admin/reservations	Reservation management
/admin/customers	Customer membership management
/admin/loyalty	Loyalty programme configuration
/admin/staff	Staff and roles management
/admin/settings	Administrator settings
/staff/login	Staff sign-in
/staff/orders	Staff order workspace
/403	Access-denied page


Database schema overview
Neon PostgreSQL stores the application's persistent records. Better Auth manages authentication data, while the restaurant tables represent operational records and authorization rules.
Table	Main responsibility
user, session, account, verification	Better Auth identities, sessions, credentials and verification records
menu_items	Menu item details and pricing
orders	Customer, totals, status and linked reservation
order_items	Order line items, quantities and purchase prices
order_status_history	Order status audit history
cafe_tables	Café table numbers, capacity and availability configuration
table_reservations	Customer bookings and reservation status
staff_members, staff_roles, role_permissions	Staff identities, roles and assigned permissions
customer_profiles, customer_roles, customer_role_permissions	Customer membership and authorization
loyalty_settings	Programme configuration
loyalty_transactions	Reward transaction records


Orders link to customers, order items link to orders, reservations link to customers and café tables, and customer profiles link to user identities and membership roles. Monetary amounts are stored in integer paisa to avoid floating-point currency errors.

For local development, connect to a provisioned Neon database containing the application schema and required reference records (including menu data, café tables and roles). The schema overview above documents the database structure; it is not an executable fresh-database migration. No customer records or authentication secrets are included in this README.
Local installation and setup
Prerequisites
- Node.js (a version compatible with the project's Next.js release)
- npm and Git
- A provisioned Neon PostgreSQL database
- Better Auth secret
- Resend account and API key for password recovery email testing
1. Clone the repository
Clone this GitHub repository and open the project root in a terminal.
npm install
2. Configure environment variables
Create a .env.local file in the project root with your own values:
DATABASE_URL=your_neon_postgresql_connection_string
BETTER_AUTH_SECRET=your_secure_random_secret
BETTER_AUTH_URL=http://localhost:3000
RESEND_API_KEY=your_resend_api_key
EMAIL_FROM="Brew & Bean <onboarding@resend.dev>"
Variable	Purpose
DATABASE_URL	Connection to the provisioned Neon database
BETTER_AUTH_SECRET	Secret used by Better Auth
BETTER_AUTH_URL	Base URL for authentication
RESEND_API_KEY	API key for password recovery emails
EMAIL_FROM	Authorized password recovery sender


Keep .env.local and all actual credentials private. Never commit database connection strings, authentication secrets or email service API keys.
3. Start the development server
npm run dev
Open http://localhost:3000 in your browser.
4. Type checking and production build
npx tsc --noEmit
npm run build
npm run start
Deployment
Brew & Bean is hosted on Vercel, with NeonDB providing persistent cloud database storage. To deploy the repository, import it into Vercel, configure the environment variables in the project settings and set BETTER_AUTH_URL to the production website URL. Keep all credentials in Vercel's environment configuration.

Deployment URL: https://brew-and-bean-roan.vercel.app/

-->Project demonstration
The main assignment flows can be demonstrated by browsing the public menu, registering a customer, making a reservation, submitting an order, reviewing customer-specific history, managing menu items as Super Admin and completing an eligible order. The staff console demonstrates restricted order permissions. The customer management and rewards interfaces demonstrate the additional membership-based authorization functionality.
Developed as Project 1 — Restaurant Website for the Full-Stack Dynamic Website Assignment, with additional restaurant-management and account-security functionality.