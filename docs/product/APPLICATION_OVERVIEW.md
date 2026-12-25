# MFC V1 — Application Overview

**Status:** Product direction confirmed; detailed workflows are defined in the relevant module documents.

## Product model

MFC is a focused restaurant ordering and delivery platform for the MFC brand and its service areas. It follows the core ordering convenience of large food-ordering platforms, but it is not an open marketplace and does not serve unrelated restaurants.

V1 covers one MFC restaurant brand and **two active branches**:
- Thagarapuvalasa
- Sangivalasa

**Pydibhimavaram** remains excluded from V1.

Customers can place **dine-in** (QR-code or staff-assisted ordering), **pickup** (collection from the assigned branch) and **delivery** (MFC's own riders) orders. Customers can also request **table reservations** as a separate capability (not a fulfilment mode). Each order is routed internally to an eligible active V1 branch.

## Three applications

### 1. Customer Website
The customer-facing ordering experience:
- Browse MFC menu, item details, prices and availability.
- Manage cart and place dine-in, pickup or delivery orders.
- Register and authenticate before placing an order; guest checkout is not supported.
- View personal order history and authorized order status.
- View order confirmation and authorized order status.

### 2. Admin Dashboard
A staff-only operations application:
- Manage orders and branch operations.
- Manage menu, categories, prices and availability.
- Support order review and kitchen operations.
- Manage staff access and branch-scoped permissions.
- Manage rider operations and delivery assignments.
- View operational reporting.

Access is restricted to authorized MFC staff. Permissions are role-based and enforced by the server.

### 3. Rider App
An application for MFC's own delivery riders:
- Secure rider access.
- Set personal availability online or offline.
- View and manage assigned deliveries.
- Access necessary delivery details.
- Update delivery progress and confirm completion.
- Review delivery history.

MFC uses its own riders in V1. Third-party delivery partner integration is not part of the current scope.

## Shared platform

The applications use one shared MFC backend and PostgreSQL source of truth. The MFC backend owns customer/staff/rider authentication, session management, authorization and business logic. Supabase is used as managed PostgreSQL database infrastructure only; Supabase Auth and Supabase application APIs are not the identity or business-logic layer. Shared capabilities include identity and authorization, menu and pricing, branch routing, order lifecycle, delivery assignment, audit history and notifications.

The applications are separate user experiences; they are not separate commerce systems.

## Confirmed boundaries

- One restaurant brand, not a multi-restaurant marketplace.
- Three named branches in the V1 baseline.
- Dine-in, pickup and delivery are supported.
- Own-fleet delivery.
- Staff-only admin dashboard.
- Riders control their own online/offline availability.
- Customer account authentication is required before order placement; guest checkout is excluded.
- Every order is reviewed by authorized branch staff before preparation.
- Each accepted order enters its assigned branch's shared kitchen queue.
- Ready delivery orders are manually assigned by authorized branch staff to eligible Online riders. Automatic dispatch is excluded from V1.

## Still open

Rider assignment is manual in V1. Rider acceptance/decline, delivery zones, fees, operating hours, notifications and exception handling remain open.

Do not infer or invent branch addresses, service coverage, delivery charges, rider employment policies or operating hours.
