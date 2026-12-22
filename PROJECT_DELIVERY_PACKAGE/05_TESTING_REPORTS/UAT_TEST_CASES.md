# UAT Test Cases

Use this checklist during client UAT/staging or production smoke testing.

## A. Authentication & Roles

| ID | Scenario | Steps | Expected Result | Pass/Fail | Notes |
|---|---|---|---|---|---|
| AUTH-01 | Admin login | Login with admin credentials | Admin lands on dashboard |  |  |
| AUTH-02 | Manager login | Login as manager | Manager sees permitted pages only |  |  |
| AUTH-03 | Operator login | Login as operator | Operator lands on allowed workspace |  |  |
| AUTH-04 | Delivery login | Login as delivery | Delivery lands on allowed workspace |  |  |
| AUTH-05 | Logout | Logout from dashboard/mobile | Session cleared immediately |  |  |
| AUTH-06 | Back button after logout | Logout then press browser back | No unauthorized page access; redirected to login |  |  |
| AUTH-07 | Role route protection | Operator/Delivery open admin URL directly | Redirected/blocked |  |  |

## B. Customer Mobile Flow

| ID | Scenario | Steps | Expected Result | Pass/Fail | Notes |
|---|---|---|---|---|---|
| CUST-01 | Registration | Register with valid details + branch + policy | Account created |  |  |
| CUST-02 | Login | Login as customer | Home opens |  |  |
| CUST-03 | Promotions carousel | Open home | Promotions show, swipe works, auto-slide works, video loops |  |  |
| CUST-04 | Create order | Book service | Order created |  |  |
| CUST-05 | Payment submission | Submit deposit/final proof | Payment recorded as pending/appropriate status |  |  |
| CUST-06 | Order tracking | Open order detail | Status/timeline/details visible |  |  |
| CUST-07 | History | Open history | Past orders visible with pickup/return person |  |  |
| CUST-08 | Delete account | Profile > Delete account | Account deleted/anonymized per rules |  |  |

## C. Operations

| ID | Scenario | Steps | Expected Result | Pass/Fail | Notes |
|---|---|---|---|---|---|
| OPS-01 | Manager confirms order | Confirm placed order | Status updates |  |  |
| OPS-02 | Assign pickup | Assign delivery person | Pickup assigned |  |  |
| OPS-03 | Operator processing | Operator updates washing task | Status updates |  |  |
| OPS-04 | Assign return | Assign return delivery | Return assigned |  |  |
| OPS-05 | Delivery completion | Complete return delivery | Order delivered; customer notified |  |  |
| OPS-06 | History scoping | Operator/delivery view history | Only assigned records visible |  |  |

## D. Admin/Content

| ID | Scenario | Steps | Expected Result | Pass/Fail | Notes |
|---|---|---|---|---|---|
| ADM-01 | Create promotion image | Upload image and publish | Shows on mobile home |  |  |
| ADM-02 | Create promotion video | Upload video and publish | Auto-plays/loops on mobile |  |  |
| ADM-03 | Max 4 active | Try activating >4 | Validation prevents |  |  |
| ADM-04 | Hide/delete promotion | Hide/delete item | Mobile carousel updates |  |  |

## E. Notifications

| ID | Scenario | Steps | Expected Result | Pass/Fail | Notes |
|---|---|---|---|---|---|
| NOTIF-01 | In-app notification | Trigger order update | Notification appears in app/dashboard |  |  |
| NOTIF-02 | Mobile push | Trigger order update | FCM push received on device |  |  |
| NOTIF-03 | Dashboard web push | Trigger order update | Browser push received |  |  |
| NOTIF-04 | Clear notifications | Clear all | Notifications removed |  |  |
