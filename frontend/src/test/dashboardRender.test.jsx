import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { ColorModeProvider } from '../theme/ColorModeContext';
import { AuthProvider } from '../context/AuthContext';
import { NotificationProvider } from '../context/NotificationContext';
import { TaskStatusProvider } from '../context/TaskStatusContext';

import OwnerDashboard from '../pages/owner/OwnerDashboard';
import ManagerDashboard from '../pages/manager/ManagerDashboard';
import EmployeeDashboard from '../pages/employee/EmployeeDashboard';
import SalesDashboard from '../pages/sales/SalesDashboard';
import HrDashboard from '../pages/hr/HrDashboard';
import SkillCoverageTab from '../pages/hr/tabs/SkillCoverageTab';
import ResourceRequestsTab from '../pages/hr/tabs/ResourceRequestsTab';
import TimesheetTab from '../pages/employee/tabs/TimesheetTab';
import YearlyPlanTab from '../pages/employee/tabs/YearlyPlanTab';
import TeamAppraisalsTab from '../pages/manager/tabs/TeamAppraisalsTab';
import ManagerProjectsTab from '../pages/manager/tabs/ProjectsTab';
import PlanProjectTab from '../pages/manager/tabs/PlanProjectTab';
import ProjectClosureTab from '../pages/manager/tabs/ProjectClosureTab';
import AvailabilityTab from '../pages/manager/tabs/AvailabilityTab';
import ResourceAllocationTab from '../pages/manager/tabs/ResourceAllocationTab';
import ManagerTasksTab from '../pages/manager/tabs/TasksTab';
import ManagerTimesheetsTab from '../pages/manager/tabs/TimesheetsTab';
import EmployeeTasksTab from '../pages/employee/tabs/MyTasksTab';
import OwnerRequestsInboxTab from '../pages/owner/tabs/RequestsInboxTab';
import PipelineTab from '../pages/sales/tabs/PipelineTab';
import ClientsTab from '../pages/sales/tabs/ClientsTab';
import CreateProjectTab from '../pages/sales/tabs/CreateProjectTab';
import SalesRevenueTab from '../pages/sales/tabs/RevenueTab';
import CertificatesTab from '../pages/hr/tabs/CertificatesTab';
import HrLeaveTab from '../pages/hr/tabs/LeaveTab';
import EmployeeLeaveTab from '../pages/employee/tabs/LeaveTab';
import AuditLogTab from '../pages/owner/tabs/AuditLogTab';
import UsersSettingsTab from '../pages/owner/tabs/UsersSettingsTab';
import LogHoursDialog from '../pages/employee/LogHoursDialog';
import LoginPage from '../pages/auth/LoginPage';
import AppShell from '../components/layout/AppShell';

function renderWithProviders(ui) {
  return render(
    <BrowserRouter>
      <ColorModeProvider>
        <AuthProvider>
          <NotificationProvider>
            <TaskStatusProvider>
              {ui}
            </TaskStatusProvider>
          </NotificationProvider>
        </AuthProvider>
      </ColorModeProvider>
    </BrowserRouter>
  );
}

describe('Dashboard Component Render Tests', () => {
  it('renders AppShell without crashing', () => {
    expect(() => renderWithProviders(<AppShell />)).not.toThrow();
  });

  it('renders LoginPage without crashing', () => {
    expect(() => renderWithProviders(<LoginPage />)).not.toThrow();
  });

  it('renders OwnerDashboard without crashing', () => {
    expect(() => renderWithProviders(<OwnerDashboard />)).not.toThrow();
  });

  it('renders ManagerDashboard without crashing', () => {
    const { getByText, queryByText } = renderWithProviders(<ManagerDashboard />);
    expect(getByText('Resource Allocation & Delivery')).toBeTruthy();
    expect(getByText('TASK DELIVERY PROGRESS')).toBeTruthy();
    expect(getByText('Timesheet Approvals')).toBeTruthy();
    expect(queryByText('Timesheet Approvals (11)')).toBeNull();
    expect(queryByText('WORK COMPLETED')).toBeNull();
    expect(queryByText('Durgadas Barhate')).toBeNull();
  });

  it('hides Project Manager and Over-allocated labels, and builds timeline from active allocated tasks', () => {
    const view = renderWithProviders(
      <ResourceAllocationTab
        project={{ id: 'proj-1', name: 'BMC Control-M' }}
        employees={[
          { id: 'emp-mgr-1', name: 'Durgadas Barhate', designation: 'Project Manager', skills: [] },
          { id: 'emp-4', name: 'Test Employee', designation: 'Developer', skillMatchPct: 80, skills: [] },
        ]}
        tasks={[
          {
            id: 't1',
            title: 'Write API tests',
            projectId: 'proj-1',
            projectName: 'BMC Control-M',
            assigneeId: 'emp-4',
            assigneeName: 'Test Employee',
            estimateHrs: 16,
            startDate: '2026-11-08',
            dueDate: '2026-11-12',
            status: 'todo',
          },
          {
            id: 't2',
            title: 'Set up repository',
            projectId: 'proj-1',
            projectName: 'BMC Control-M',
            assigneeId: 'emp-4',
            assigneeName: 'Test Employee',
            estimateHrs: 8,
            startDate: '2026-11-01',
            dueDate: '2026-11-03',
            status: 'done',
          },
        ]}
        allocations={[]}
      />
    );
    expect(view.getByText('Test Employee')).toBeTruthy();
    expect(view.getByText('Resource Allocation & Timeline')).toBeTruthy();
    expect(view.queryByText(/Resource Allocation & Timeline —/)).toBeNull();
    expect(view.getByText('Primary Active Project')).toBeTruthy();
    expect(view.getByText(/Write API tests/)).toBeTruthy();
    expect(view.queryByText(/Set up repository/)).toBeNull();
    expect(view.queryByText(/Over-allocated/i)).toBeNull();
    expect(view.queryByText('Durgadas Barhate')).toBeNull();
    expect(view.queryByText('80%')).toBeNull();
  });

  it('renders EmployeeDashboard without crashing', () => {
    expect(() => renderWithProviders(<EmployeeDashboard />)).not.toThrow();
  });

  it('renders LogHoursDialog open without crashing', () => {
    expect(() =>
      renderWithProviders(
        <LogHoursDialog
          open={true}
          tasks={[{ id: 't-1', title: 'Test Task', projectName: 'Test Proj', estimateHrs: 8, loggedHrs: 2 }]}
          leaves={[{ status: 'approved', fromDate: '2026-11-10', toDate: '2026-11-12' }]}
          onClose={() => {}}
        />
      )
    ).not.toThrow();
  });

  it('renders SalesDashboard without crashing', () => {
    const { getByRole, queryByRole } = renderWithProviders(<SalesDashboard />);
    expect(queryByRole('button', { name: 'New project' })).toBeNull();
    expect(getByRole('tab', { name: 'New Project Opportunities' })).toBeTruthy();
    expect(queryByRole('tab', { name: 'Pipeline' })).toBeNull();
  });

  it('renders HrDashboard without crashing', () => {
    expect(() => renderWithProviders(<HrDashboard />)).not.toThrow();
  });

  it('renders SkillCoverageTab as Skill Allocation Matrix', () => {
    const { getByText } = renderWithProviders(<SkillCoverageTab />);
    expect(getByText('Skill Allocation Matrix')).toBeTruthy();
  });

  it('renders HR ResourceRequestsTab without removed inline recruit section', () => {
    const { getByText, queryByText } = renderWithProviders(
      <ResourceRequestsTab
        requests={[
          {
            id: 'req-1',
            projectName: 'BMC Control-M',
            managerName: 'Durgadas Barhate',
            status: 'sent_to_owner',
            lines: [{ skillName: 'AWS', peopleCount: 1 }],
          },
        ]}
        employees={[]}
      />
    );
    expect(getByText('Resource Staffing Inbox (HR-1)')).toBeTruthy();
    expect(queryByText(/No Free Internal Match/i)).toBeNull();
  });

  it('renders Employee Weekly Timesheet Matrix cleanly in clock HH.MM format', () => {
    const { getByText, getAllByDisplayValue, queryByDisplayValue } = renderWithProviders(
      <TimesheetTab
        rows={[
          { id: 'r1', project: 'BMC Control-M', task: 'Write API tests', hours: [4.8, 4.8, 4.8, 4.8, 4.8, 0, 0] },
          { id: 'r2', project: 'ElliotAI', task: 'Delivery', hours: [3.2, 3.2, 3.2, 3.2, 3.2, 0, 0] },
        ]}
      />
    );
    expect(getByText('Weekly Timesheet Matrix')).toBeTruthy();
    expect(getAllByDisplayValue('4.48').length).toBe(5);
    expect(getAllByDisplayValue('3.12').length).toBe(5);
    expect(queryByDisplayValue('4.8')).toBeNull();
    expect(queryByDisplayValue('3.2')).toBeNull();
    expect(getByText('24.00')).toBeTruthy();
    expect(getByText('16.00')).toBeTruthy();
    expect(getByText('40.00 hrs')).toBeTruthy();
  });

  it('renders Yearly Goal Plan workflow across Employee, Manager, and Owner Audit Log tabs', () => {
    const empView = renderWithProviders(<YearlyPlanTab />);
    expect(empView.getByText(/Yearly Goal Plan \(/i)).toBeTruthy();
    expect(empView.queryByText(/APPROVAL PIPELINE/i)).toBeNull();

    const mgrView = renderWithProviders(<TeamAppraisalsTab />);
    expect(mgrView.getByText('Team Yearly Goal Plans & Verification')).toBeTruthy();

    const ownerAuditView = renderWithProviders(<AuditLogTab />);
    expect(ownerAuditView.getByText('Yearly Goal Plans')).toBeTruthy();
    expect(ownerAuditView.queryByText(/Ready for Appraisal/i)).toBeNull();
    expect(ownerAuditView.queryByText('System Audit Trail & Event Logs')).toBeNull();
  });

  it('renders authority document views across HR Certificates, Manager Projects, and Owner Users', () => {
    const hrCertsView = renderWithProviders(
      <CertificatesTab
        certificates={[{ id: 'c1', employeeName: 'S. Iyer', title: 'Control-M Cert', skillName: 'Control-M', status: 'self_reported' }]}
      />
    );
    expect(hrCertsView.getByText('View Doc')).toBeTruthy();

    const mgrProjView = renderWithProviders(
      <ManagerProjectsTab
        projects={[
          { id: 'p1', name: 'BMC Control-M', client: 'BMC', status: 'active', documents: [{ id: 'd1', name: 'SOW.pdf', type: 'SOW' }] },
        ]}
      />
    );
    expect(mgrProjView.getByText('Project Docs')).toBeTruthy();

    const ownerUsersView = renderWithProviders(
      <UsersSettingsTab
        users={[{ id: 'u1', name: 'New Hire', email: 'hire@elliot.com', role: 'employee', isActive: true, resumeName: 'Resume.pdf' }]}
      />
    );
    expect(ownerUsersView.getByText('View Resume')).toBeTruthy();
  });

  it('renders Sales labels, Manager Assigned To header, and Leave approval controls', () => {
    const pipelineView = renderWithProviders(<PipelineTab deals={[]} clients={[]} />);
    expect(pipelineView.getByText('Sales Opportunity Pipeline')).toBeTruthy();
    expect(pipelineView.queryByText(/SA-4/)).toBeNull();

    const clientsView = renderWithProviders(<ClientsTab clients={[]} />);
    expect(clientsView.getByText('+ Add Client')).toBeTruthy();

    const planTasksView = renderWithProviders(
      <PlanProjectTab
        project={{ id: 'p1', name: 'BMC Control-M' }}
        tasks={[
          { id: 't1', projectId: 'p1', title: 'Test Task', assigneeName: 'S. Iyer', status: 'todo' },
          { id: 't2', projectId: 'p1', title: 'Completed Deliverable', assigneeName: 'P. Nair', status: 'done' },
        ]}
        section="tasks"
      />
    );
    expect(planTasksView.getByText('Assigned To')).toBeTruthy();
    expect(planTasksView.getByText('Test Task')).toBeTruthy();
    expect(planTasksView.getByText('Delete')).toBeTruthy();
    expect(planTasksView.queryByText('Completed Deliverable')).toBeNull();

    const kanbanView = renderWithProviders(
      <ManagerTasksTab
        tasks={[{ id: 't1', projectId: 'p1', title: 'Kanban Task', projectName: 'BMC Control-M', assigneeName: 'S. Iyer', status: 'todo' }]}
      />
    );
    const deleteBtn = kanbanView.getByLabelText('Delete Kanban Task');
    fireEvent.click(deleteBtn);
    expect(kanbanView.getByText('Delete Task?')).toBeTruthy();
    expect(kanbanView.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    expect(kanbanView.getByRole('button', { name: 'Delete Task' })).toBeTruthy();
    fireEvent.click(kanbanView.getByRole('button', { name: 'Cancel' }));

    // Column three-dots Delete with confirmation on any status (e.g. To Do)
    const todoColMenuBtn = kanbanView.getByLabelText('Column actions for To Do');
    fireEvent.click(todoColMenuBtn);
    const deleteColItem = kanbanView.getByRole('menuitem', { name: 'Delete' });
    fireEvent.click(deleteColItem);
    expect(kanbanView.getByText('Delete Status Column?')).toBeTruthy();
    expect(kanbanView.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    expect(kanbanView.getByRole('button', { name: 'Delete' })).toBeTruthy();
    fireEvent.click(kanbanView.getByRole('button', { name: 'Delete' }));
    expect(kanbanView.queryByLabelText('Column actions for To Do')).toBeNull();
    localStorage.removeItem('bmc_custom_task_statuses');

    const empLeaveView = renderWithProviders(<EmployeeLeaveTab leaves={[]} leaveSummary={{ balance: 14 }} />);
    expect(empLeaveView.getByText('Apply Leave')).toBeTruthy();
    expect(empLeaveView.queryByText('HR Portal & Sheet Sync Exceptions')).toBeNull();

    const hrLeaveView = renderWithProviders(
      <HrLeaveTab
        leaves={[{ id: 'l1', employeeName: 'A. Rao', type: 'Privilege Leave', fromDate: '2026-12-08', toDate: '2026-12-08', days: 1, status: 'applied' }]}
      />
    );
    expect(hrLeaveView.getByText('Leave Management & Delivery Clashes')).toBeTruthy();
    expect(hrLeaveView.queryByText(/HR-5/)).toBeNull();
    expect(hrLeaveView.getByText('Approve')).toBeTruthy();

    const closureView = renderWithProviders(
      <ProjectClosureTab
        projects={[{ id: 'proj-1', name: 'BMC Control-M', client: 'BMC' }]}
        allocations={[
          { id: 'a1', projectId: 'proj-1', employeeName: 'Test Employee', role: 'Developer', percent: 60, toDate: '2027-03-31' },
        ]}
      />
    );
    expect(closureView.getByText('Release Schedule')).toBeTruthy();
    expect(closureView.getByText('Test Employee')).toBeTruthy();
    expect(closureView.queryByText(/Closure & Resource Release/i)).toBeNull();

    const salesRevenueView = renderWithProviders(
      <SalesRevenueTab
        revenueData={[
          { project: 'BMC Control-M', client: 'BMC Software', contractValue: 12500000, invoiced: 7500000 },
        ]}
      />
    );
    expect(salesRevenueView.getByText('Contract Value vs Invoiced Value per Project')).toBeTruthy();
  });

  it('does not render Leave Approvals (Forwarded by HR) in Owner Requests Inbox', () => {
    const ownerInboxView = renderWithProviders(
      <OwnerRequestsInboxTab
        requests={[]}
      />
    );
    expect(ownerInboxView.getByText('Requests Inbox')).toBeTruthy();
    expect(ownerInboxView.queryByText('Leave Approvals (Forwarded by HR)')).toBeNull();
  });

  it('renders Employee task project dropdown, status bars on all tasks, and hides My projects table', () => {
    const empTasksView = renderWithProviders(
      <EmployeeTasksTab
        tasks={[
          { id: 't-todo', title: 'Write unit specs', projectName: 'BMC Control-M', status: 'todo', estimateHrs: 6, loggedHrs: 0, dueDate: '2026-12-10' },
          {
            id: 't-prog',
            title: 'Active timer work',
            projectName: 'BMC Control-M',
            status: 'in_progress',
            estimateHrs: 4,
            loggedHrs: 1.5,
            workDate: '2026-12-06',
            startedAt: '2026-12-06T07:00:00.000Z',
          },
          { id: 't-ai', title: 'ElliotAI task', projectName: 'ElliotAI', status: 'blocked', estimateHrs: 8, loggedHrs: 2, dueDate: '2026-12-15' },
        ]}
        myProjects={[
          { projectId: 'proj-1', projectName: 'BMC Control-M', percent: 60 },
          { projectId: 'proj-3', projectName: 'ElliotAI', percent: 40 },
        ]}
      />
    );
    expect(empTasksView.queryByText('Task Status Overview')).toBeNull();
    expect(empTasksView.getByLabelText('Select Project')).toBeTruthy();
    expect(empTasksView.queryByText('My projects')).toBeNull();
    expect(empTasksView.getAllByRole('button', { name: /Start Task/i }).length).toBeGreaterThan(0);
    expect(empTasksView.getByRole('button', { name: /Complete & Log/i })).toBeTruthy();
    expect(empTasksView.getByText(/1\.30 of 4\.00 hrs/)).toBeTruthy();
    expect(empTasksView.queryByRole('progressbar')).toBeNull();

    fireEvent.mouseDown(empTasksView.getByLabelText('Select Project'));
    fireEvent.click(empTasksView.getByRole('option', { name: 'ElliotAI' }));
    expect(empTasksView.getByText('ElliotAI task')).toBeTruthy();
    expect(empTasksView.queryByText('Write unit specs')).toBeNull();
  });

  it('renders Team Availability Matrix without (Next 8 Weeks) suffix', () => {
    const availView = renderWithProviders(
      <AvailabilityTab
        availabilityData={{
          weekLabels: ['W1', 'W2', 'W3', 'W4'],
          monthGroups: [{ label: 'Nov 2026', span: 4 }],
          people: [{ name: 'P. Nair', designation: 'QA', weeks: [60, 60, 60, 60] }],
        }}
        employees={[]}
        allocations={[]}
      />
    );
    expect(availView.getByText('Team Availability Matrix')).toBeTruthy();
    expect(availView.queryByText(/Next 8 Weeks/i)).toBeNull();
  });

  it('renders Manager Timesheet Approvals with Month & Week dropdowns and hours-only column', () => {
    const mgrTimesheetView = renderWithProviders(
      <ManagerTimesheetsTab
        weeks={[
          {
            id: 'tsw-test',
            employeeId: 'emp-4',
            employeeName: 'Test Employee',
            weekStart: '2026-11-02',
            hoursLogged: 3.5,
            weeklyCapacity: 40,
            status: 'submitted',
          },
        ]}
        timeEntries={[
          { id: 'te-t1', employeeId: 'emp-4', workDate: '2026-11-02', hours: 3.5 },
        ]}
      />
    );
    expect(mgrTimesheetView.getByLabelText('Month')).toBeTruthy();
    expect(mgrTimesheetView.getByLabelText('Week')).toBeTruthy();
    expect(mgrTimesheetView.getByText('3.30 hrs')).toBeTruthy();
    expect(mgrTimesheetView.queryByText(/\/ 40h/)).toBeNull();
  });

  it('enforces eligibility block and weekly capacity check in PlanProjectTab', () => {
    const planPeopleView = renderWithProviders(
      <PlanProjectTab
        project={{ id: 'p1', name: 'BMC Control-M', startDate: '2026-04-01', dueDate: '2026-10-31' }}
        matches={[
          {
            id: 'emp-1',
            name: 'S. Iyer',
            designation: 'Senior Engineer',
            decision: 'eligible',
            primaryPercent: 100,
            secondaryPercent: 100,
            overallScore: 100,
            availability: 'available',
            freeOnStart: 100,
          },
          {
            id: 'emp-2',
            name: 'R. Verma',
            designation: 'Engineer',
            decision: 'not_eligible',
            primaryPercent: 50,
            secondaryPercent: 100,
            overallScore: 60,
            availability: 'available',
            freeOnStart: 100,
          },
        ]}
        allocations={[]}
        tasks={[]}
        leaves={[]}
        section="planning"
      />
    );

    expect(
      planPeopleView.getByText(/Check skill eligibility first \(Primary ≥ 80%, Secondary ≥ 50%; 80% Primary \+ 20% Secondary\), then verify weekly hours ≤ 100%\./)
    ).toBeTruthy();
    expect(planPeopleView.getByText('Eligibility')).toBeTruthy();
    expect(planPeopleView.getByText('Overall Score')).toBeTruthy();

    const notEligibleBtn = planPeopleView.getByRole('button', { name: 'Not eligible' });
    expect(notEligibleBtn.disabled).toBe(true);

    const allocateBtn = planPeopleView.getByRole('button', { name: 'Allocate' });
    expect(allocateBtn.disabled).toBe(false);
    fireEvent.click(allocateBtn);
    expect(planPeopleView.getByText(/Weekly Period Check \(/)).toBeTruthy();
  });

  it('renders Primary (80%) and Secondary (20%) skill controls with 1-4 levels in CreateProjectTab', () => {
    const createProjView = renderWithProviders(
      <CreateProjectTab clients={[]} managers={[]} />
    );
    expect(createProjView.getByText(/REQUIRED SKILLS — PRIMARY \(80%\) & SECONDARY \(20%\)/)).toBeTruthy();
    expect(createProjView.getAllByLabelText(/Skill category for/i).length).toBeGreaterThan(0);
    expect(createProjView.getAllByLabelText(/Required level for/i).length).toBeGreaterThan(0);
  });
});
