import { Routes } from '@angular/router';
import { roleGuard } from './core/auth.guard';
import { ShellComponent } from './shared/shell.component';
import { LandingComponent } from './pages/landing/landing.component';
import { AuthComponent } from './pages/auth/auth.component';
import { CustomerDashboardComponent } from './pages/customer/customer-dashboard.component';
import { PoliciesComponent } from './pages/customer/policies.component';
import { SubmitClaimComponent } from './pages/customer/submit-claim.component';
import { ClaimsTrackerComponent } from './pages/customer/claims-tracker.component';
import { AssistantComponent } from './pages/customer/assistant.component';
import { EmployeeDashboardComponent } from './pages/employee/employee-dashboard.component';
import { ClaimReviewComponent } from './pages/employee/claim-review.component';
import { AdminDashboardComponent } from './pages/admin/admin-dashboard.component';
import { AdminPoliciesComponent } from './pages/admin/admin-policies.component';
import { AdminUsersComponent } from './pages/admin/admin-users.component';
import { NotificationsComponent } from './pages/notifications/notifications.component';
import { ProfileComponent } from './pages/profile/profile.component';

export const routes: Routes = [
  { path: '', component: LandingComponent },
  { path: 'auth/login', component: AuthComponent, data: { mode: 'login' } },
  { path: 'auth/register', component: AuthComponent, data: { mode: 'register' } },
  {
    path: '',
    component: ShellComponent,
    canActivate: [roleGuard(['CUSTOMER', 'EMPLOYEE', 'ADMIN'])],
    children: [
      { path: 'customer/dashboard', component: CustomerDashboardComponent, canActivate: [roleGuard(['CUSTOMER'])] },
      { path: 'customer/policies', component: PoliciesComponent },
      { path: 'customer/submit-claim', component: SubmitClaimComponent, canActivate: [roleGuard(['CUSTOMER'])] },
      { path: 'customer/claims', component: ClaimsTrackerComponent, canActivate: [roleGuard(['CUSTOMER'])] },
      { path: 'customer/assistant', component: AssistantComponent },

      { path: 'employee/dashboard', component: EmployeeDashboardComponent, canActivate: [roleGuard(['EMPLOYEE', 'ADMIN'])] },
      { path: 'employee/claims/:claimId', component: ClaimReviewComponent, canActivate: [roleGuard(['EMPLOYEE', 'ADMIN'])] },

      { path: 'admin/dashboard', component: AdminDashboardComponent, canActivate: [roleGuard(['ADMIN'])] },
      { path: 'admin/policies', component: AdminPoliciesComponent, canActivate: [roleGuard(['ADMIN'])] },
      { path: 'admin/users', component: AdminUsersComponent, canActivate: [roleGuard(['ADMIN'])] },

      { path: 'notifications', component: NotificationsComponent },
      { path: 'profile', component: ProfileComponent },
    ],
  },
  { path: '**', redirectTo: '' },
];
