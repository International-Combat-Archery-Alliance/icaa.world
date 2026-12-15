import { useState, useMemo } from 'react';
import { useTitle } from 'react-use';
import { useLocation, useNavigate } from 'react-router-dom';
import type { DateRange } from 'react-day-picker';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  useGetEvent,
  useGetEvents,
  useUpdateEventDataAfterMutate,
} from '@/hooks/useEvent';
import { useQueryParamState } from '@/hooks/useQueryParamState';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import EventRegistrationTable from '@/components/EventRegistrationTable';
import { AdminCircuitConsole } from '@/components/AdminCircuitConsole';
import { AdminEventTeams } from '@/components/AdminEventTeams';
import { AdminScheduleConsole } from '@/components/AdminScheduleConsole';
import { AdminTeamsManager } from '@/components/AdminTeamsManager';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { AdminEventForm, AdminEventMode } from '@/components/AdminEventForm';
import { AssetBrowser } from '@/components/AssetBrowser';
import { DonationList } from '@/components/DonationList';
import { DonationByState } from '@/components/DonationByState';
import { ArticleEditor } from '@/components/ArticleEditor';
import { ArticleList } from '@/components/ArticleList';
import { AdminPollForm } from '@/components/AdminPollForm';
import { PollResultsDisplay } from '@/components/PollResultsDisplay';
import type { OptionMeta } from '@/components/PollResultsDisplay';
import type { Article } from '@/hooks/useArticles';
import {
  useGetPolls,
  useDeletePoll,
  useGetPollResults,
  useUpdatePollDataAfterMutate,
} from '@/hooks/useVoting';
import type { Poll } from '@/hooks/useVoting';
import { DateRangePicker } from '@/components/DateRangePicker';
import { M2MClientManager } from '@/components/M2MClientManager';
import { cn } from '@/lib/utils';
import {
  CalendarPlus,
  CalendarCog,
  Users,
  FolderOpen,
  Heart,
  FileText,
  Vote,
  Link,
  Check,
  KeyRound,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  Trophy,
  UsersRound,
  Route,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

type AdminTabId =
  | 'create-event'
  | 'edit-event'
  | 'view-registration'
  | 'event-teams'
  | 'teams'
  | 'schedule'
  | 'circuits'
  | 'assets'
  | 'articles'
  | 'donations'
  | 'polls'
  | 'm2m-clients';

interface AdminTab {
  id: AdminTabId;
  label: string;
  icon: LucideIcon;
}

const adminTabGroups: { label: string; tabs: AdminTab[] }[] = [
  {
    label: 'Events',
    tabs: [
      { id: 'create-event', label: 'Create Event', icon: CalendarPlus },
      { id: 'edit-event', label: 'Edit Event', icon: CalendarCog },
      { id: 'view-registration', label: 'View Registration', icon: Users },
      { id: 'event-teams', label: 'Event Teams', icon: UsersRound },
      { id: 'teams', label: 'Teams', icon: Shield },
      { id: 'schedule', label: 'Schedule & Scores', icon: Trophy },
    ],
  },
  {
    label: 'Circuits',
    tabs: [{ id: 'circuits', label: 'Circuits', icon: Route }],
  },
  {
    label: 'Content',
    tabs: [
      { id: 'assets', label: 'Assets', icon: FolderOpen },
      { id: 'articles', label: 'Articles', icon: FileText },
    ],
  },
  {
    label: 'Engagement',
    tabs: [
      { id: 'donations', label: 'Donations', icon: Heart },
      { id: 'polls', label: 'Polls', icon: Vote },
    ],
  },
  {
    label: 'System',
    tabs: [{ id: 'm2m-clients', label: 'M2M Clients', icon: KeyRound }],
  },
];

export function AdminPage() {
  useTitle('Admin Panel - ICAA');
  const location = useLocation();
  const navigate = useNavigate();
  const [eventId, setEventId] = useQueryParamState('event');
  const [circuitId, setCircuitId] = useQueryParamState('circuit');
  const [donationDateRange, setDonationDateRange] = useState<
    DateRange | undefined
  >(undefined);
  const [editingArticle, setEditingArticle] = useState<
    Article | undefined | null
  >(undefined);
  const [editingPoll, setEditingPoll] = useState<Poll | undefined>(undefined);
  const [pollAction, setPollAction] = useState<'list' | 'create' | 'edit'>(
    'list',
  );
  const [navCollapsed, setNavCollapsed] = useState<boolean>(
    () => localStorage.getItem('icaa-admin-nav') === 'collapsed',
  );

  const hash = location.hash.replace('#', '') as AdminTabId;
  const activeTab = adminTabGroups
    .flatMap((group) => group.tabs)
    .find((tab) => tab.id === hash)
    ? hash
    : 'create-event';

  const handleTabChange = (value: string) => {
    navigate(
      {
        pathname: location.pathname,
        search: location.search,
        hash: `#${value}`,
      },
      { replace: true },
    );
  };

  const toggleNavCollapsed = () => {
    setNavCollapsed((prev) => {
      localStorage.setItem('icaa-admin-nav', prev ? 'expanded' : 'collapsed');
      return !prev;
    });
  };

  return (
    <section id="admin" className="admin-section">
      <Tabs
        value={activeTab}
        onValueChange={handleTabChange}
        className="mx-auto w-full max-w-screen-xl p-4 md:py-6 md:pr-6 md:pl-0"
      >
        <div className="flex flex-col gap-6 md:flex-row">
          <div
            className={cn(
              'md:sticky md:top-0 md:self-start',
              !navCollapsed && 'md:w-52 md:shrink-0',
            )}
          >
            <div
              className={cn(
                'mb-2 hidden items-center md:flex md:pl-3',
                navCollapsed ? 'md:justify-center' : 'md:justify-between',
              )}
            >
              {!navCollapsed && (
                <span className="text-muted-foreground px-3 text-xs font-semibold tracking-wider uppercase">
                  Admin
                </span>
              )}
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleNavCollapsed}
                title={navCollapsed ? 'Show admin menu' : 'Hide admin menu'}
              >
                {navCollapsed ? (
                  <PanelLeftOpen className="h-5 w-5" />
                ) : (
                  <PanelLeftClose className="h-5 w-5" />
                )}
              </Button>
            </div>
            <TabsList
              className={cn(
                'bg-muted/50 flex h-auto w-full flex-row justify-start gap-1 overflow-x-auto rounded-lg p-1 md:flex-col md:gap-0 md:overflow-visible md:rounded-none md:rounded-r-lg md:border-r',
                !navCollapsed && 'md:w-full',
              )}
            >
              {adminTabGroups.map((group) => (
                <div
                  key={group.label}
                  className="flex shrink-0 flex-row gap-1 md:mt-2 md:w-full md:flex-col md:gap-0 md:first:mt-0"
                >
                  <span
                    className={cn(
                      'text-muted-foreground hidden px-3 py-1.5 text-xs font-semibold tracking-wider uppercase',
                      !navCollapsed && 'md:block',
                    )}
                  >
                    {group.label}
                  </span>
                  {group.tabs.map((tab) => (
                    <TabsTrigger
                      key={tab.id}
                      value={tab.id}
                      title={tab.label}
                      className={cn(
                        'flex shrink-0 items-center gap-2 px-3 py-2 text-sm font-medium rounded-md transition-all',
                        'data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm',
                        'data-[state=inactive]:text-muted-foreground data-[state=inactive]:hover:text-foreground data-[state=inactive]:hover:bg-muted',
                        'md:w-full md:px-4 md:py-2.5 md:text-base',
                        navCollapsed
                          ? 'md:justify-center md:px-3'
                          : 'md:justify-start',
                      )}
                    >
                      <tab.icon className="h-4 w-4 shrink-0 md:h-5 md:w-5" />
                      <span
                        className={cn(
                          'whitespace-nowrap',
                          navCollapsed && 'md:hidden',
                        )}
                      >
                        {tab.label}
                      </span>
                    </TabsTrigger>
                  ))}
                </div>
              ))}
            </TabsList>
          </div>
          <div className="min-w-0 flex-1">
            <TabsContent value="create-event" className="mt-0">
              <CreateEventForm />
            </TabsContent>
            <TabsContent value="edit-event" className="mt-0">
              <UpdateEventForm eventId={eventId} setEventId={setEventId} />
            </TabsContent>
            <TabsContent value="view-registration" className="mt-0">
              <Card>
                <CardHeader>
                  <CardTitle>View Registration Info</CardTitle>
                  <CardDescription>
                    Select an event to view the registration
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-6">
                    <SelectEvent
                      eventId={eventId}
                      onEventIdChange={setEventId}
                    />
                    <SignUpInfoCards eventId={eventId} />
                    <EventRegistrationTable eventId={eventId} />
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="event-teams" className="mt-0">
              <Card>
                <CardHeader>
                  <CardTitle>Event Teams</CardTitle>
                  <CardDescription>
                    Select an event to manage its confirmed participants.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-6">
                  <SelectEvent eventId={eventId} onEventIdChange={setEventId} />
                  {eventId ? (
                    <AdminEventTeams key={eventId} eventId={eventId} />
                  ) : (
                    <p className="text-muted-foreground text-sm">
                      Select an event to manage its teams.
                    </p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="teams" className="mt-0">
              <AdminTeamsManager />
            </TabsContent>
            <TabsContent value="schedule" className="mt-0">
              <Card>
                <CardHeader>
                  <CardTitle>Schedule &amp; Scores</CardTitle>
                  <CardDescription>
                    Select an event to generate its schedule, enter results, and
                    review standings.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-6">
                  <SelectEvent eventId={eventId} onEventIdChange={setEventId} />
                  {eventId ? (
                    <AdminScheduleConsole key={eventId} eventId={eventId} />
                  ) : (
                    <p className="text-muted-foreground text-sm">
                      Select an event to manage its schedule.
                    </p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="circuits" className="mt-0">
              <AdminCircuitConsole
                circuitId={circuitId}
                setCircuitId={setCircuitId}
              />
            </TabsContent>
            <TabsContent value="assets" className="mt-0">
              <Card>
                <CardHeader>
                  <CardTitle>Asset Management</CardTitle>
                  <CardDescription>
                    Upload and manage files and folders
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <AssetBrowser />
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="articles" className="mt-0">
              {editingArticle === undefined && (
                <ArticleList
                  onEdit={(article: Article) => setEditingArticle(article)}
                  onNew={() => setEditingArticle(null)}
                />
              )}
              {editingArticle !== undefined && (
                <Card key={editingArticle?.slug ?? 'new'}>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle>
                      {editingArticle
                        ? `Edit: ${editingArticle.title}`
                        : 'New Article'}
                    </CardTitle>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEditingArticle(undefined)}
                    >
                      Back to List
                    </Button>
                  </CardHeader>
                  <CardContent>
                    <ArticleEditor
                      article={editingArticle ?? undefined}
                      isNew={editingArticle === null}
                      onDelete={() => setEditingArticle(undefined)}
                    />
                  </CardContent>
                </Card>
              )}
            </TabsContent>
            <TabsContent value="donations" className="mt-0">
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Filter Donations</CardTitle>
                    <CardDescription>
                      Select a date range to filter donations
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <DateRangePicker
                      dateRange={donationDateRange}
                      onDateRangeChange={setDonationDateRange}
                      placeholder="Filter by date range"
                    />
                  </CardContent>
                </Card>
                <DonationList dateRange={donationDateRange} />
                <DonationByState dateRange={donationDateRange} />
              </div>
            </TabsContent>
            <TabsContent value="polls" className="mt-0">
              <PollManager
                action={pollAction}
                editingPoll={editingPoll}
                onActionChange={setPollAction}
                onEditPoll={setEditingPoll}
              />
            </TabsContent>
            <TabsContent value="m2m-clients" className="mt-0">
              <M2MClientManager />
            </TabsContent>
          </div>
        </div>
      </Tabs>
    </section>
  );
}

function CreateEventForm() {
  const [successDialogEventName, setSuccessDialogEventName] = useState('');

  return (
    <>
      <Card className="mx-auto w-full max-w-screen-lg">
        <CardHeader>
          <CardTitle className="text-center text-2xl font-bold">
            Create Event
          </CardTitle>
        </CardHeader>

        <CardContent className="grid gap-6">
          <AdminEventForm
            onSuccess={(v) => setSuccessDialogEventName(v.name)}
            mode={AdminEventMode.CREATE}
          />
        </CardContent>
      </Card>
      <AlertDialog
        open={successDialogEventName !== ''}
        onOpenChange={(open) => {
          if (!open) setSuccessDialogEventName('');
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Event Creation Successful!</AlertDialogTitle>
            <AlertDialogDescription>
              {successDialogEventName} has been created
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction>OK</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function UpdateEventForm({
  eventId,
  setEventId,
}: {
  eventId: string | undefined;
  setEventId: (value: string) => void;
}) {
  const [successDialogEventName, setSuccessDialogEventName] = useState('');

  const { data } = useGetEvent(eventId);

  const updateEventCache = useUpdateEventDataAfterMutate();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Edit Event</CardTitle>
        <CardDescription> Select the event to edit</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        <SelectEvent eventId={eventId} onEventIdChange={setEventId} />
        <AdminEventForm
          mode={AdminEventMode.EDIT}
          onSuccess={(v) => {
            updateEventCache(v);
            setSuccessDialogEventName(v.name);
          }}
          editData={data?.event}
        />
        <AlertDialog
          open={successDialogEventName !== ''}
          onOpenChange={(open) => {
            if (!open) setSuccessDialogEventName('');
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Event Update Successful!</AlertDialogTitle>
              <AlertDialogDescription>
                {successDialogEventName} has been updated
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogAction>OK</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}

function SelectEvent({
  eventId,
  onEventIdChange,
}: {
  eventId: string | undefined;
  onEventIdChange: (v: string) => void;
}) {
  // TODO: need to handle pagination
  const { data: events } = useGetEvents();

  return (
    <Select value={eventId ?? ''} onValueChange={onEventIdChange}>
      <SelectTrigger className="w-[180px] bg-white">
        <SelectValue placeholder="Select an Event" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {events?.pages[0].data.map((v) => (
            <SelectItem key={v.id} value={v.id}>
              {v.name}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

function SignUpInfoCards({ eventId }: { eventId: string | undefined }) {
  const { data, isLoading } = useGetEvent(eventId);
  const event = data?.event;

  if (isLoading) {
    return (
      <div className="grid grid-flow-col gap-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i}>
            <CardHeader>
              <CardTitle>
                <Skeleton className="h-4 w-full" />
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Skeleton className="h-2 w-1/4" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (event === undefined) {
    return null;
  }

  return (
    <div className="grid grid-flow-row gap-2 md:grid-flow-col">
      <Card>
        <CardHeader>
          <CardTitle>Total players</CardTitle>
        </CardHeader>
        <CardContent>{event.signUpStats.numTotalPlayers}</CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Teams signed up</CardTitle>
        </CardHeader>
        <CardContent>{event.signUpStats.numTeams}</CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Free agents</CardTitle>
        </CardHeader>
        <CardContent>
          {event.signUpStats.numTotalPlayers -
            event.signUpStats.numRosteredPlayers}
        </CardContent>
      </Card>
    </div>
  );
}

export default AdminPage;

function PollManager({
  action,
  editingPoll,
  onActionChange,
  onEditPoll,
}: {
  action: 'list' | 'create' | 'edit';
  editingPoll: Poll | undefined;
  onActionChange: (a: 'list' | 'create' | 'edit') => void;
  onEditPoll: (p: Poll | undefined) => void;
}) {
  const { data, isLoading } = useGetPolls();

  const polls = data?.pages.flatMap((page) => page.data) ?? [];

  if (action === 'create') {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Create Poll</CardTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onActionChange('list')}
          >
            Back to List
          </Button>
        </CardHeader>
        <CardContent>
          <AdminPollForm
            mode="create"
            onSuccess={() => onActionChange('list')}
          />
        </CardContent>
      </Card>
    );
  }

  if (action === 'edit' && editingPoll) {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Edit Poll: {editingPoll.name}</CardTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onEditPoll(undefined);
              onActionChange('list');
            }}
          >
            Back to List
          </Button>
        </CardHeader>
        <CardContent>
          <AdminPollForm
            mode="edit"
            poll={editingPoll}
            onSuccess={() => {
              onEditPoll(undefined);
              onActionChange('list');
            }}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Polls</CardTitle>
        <Button onClick={() => onActionChange('create')}>Create Poll</Button>
      </CardHeader>
      <CardContent>
        {isLoading && <Skeleton className="h-32 w-full" />}
        {!isLoading && polls.length === 0 && (
          <p className="text-muted-foreground text-center">
            No polls yet. Create one to get started.
          </p>
        )}
        {polls.map((poll) => (
          <PollRow
            key={poll.id}
            poll={poll}
            onEdit={() => {
              onEditPoll(poll);
              onActionChange('edit');
            }}
          />
        ))}
      </CardContent>
    </Card>
  );
}

function PollRow({ poll, onEdit }: { poll: Poll; onEdit: () => void }) {
  const [showResults, setShowResults] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const deleteMutation = useDeletePoll();
  const updatePollCache = useUpdatePollDataAfterMutate();

  const { data: results } = useGetPollResults(
    showResults ? poll.id : undefined,
  );

  const pollUrl = `${window.location.origin}/vote/${poll.id}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(pollUrl);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  };

  const optionMeta = useMemo(() => {
    const map = new Map<string, OptionMeta>();
    const options = poll.options ?? [];
    for (const opt of options) {
      if (opt.id) map.set(opt.id, opt);
    }
    for (const group of poll.groups ?? []) {
      for (const opt of group.options) {
        if (opt.id) map.set(opt.id, opt);
      }
    }
    return map;
  }, [poll]);

  return (
    <div className="mb-2 rounded-lg border p-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-medium">{poll.name}</span>
            <Badge
              variant={
                poll.status === 'Active'
                  ? 'default'
                  : poll.status === 'Upcoming'
                    ? 'secondary'
                    : 'outline'
              }
            >
              {poll.status}
            </Badge>
          </div>
          <p className="text-muted-foreground text-sm">
            {new Date(poll.startTime).toLocaleString()} —{' '}
            {new Date(poll.endTime).toLocaleString()}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowResults(!showResults)}
          >
            {showResults ? 'Hide Results' : 'Results'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCopyLink}
            title="Copy poll link"
          >
            {linkCopied ? (
              <Check className="h-4 w-4 text-green-600" />
            ) : (
              <Link className="h-4 w-4" />
            )}
            <span className="ml-1">Link</span>
          </Button>
          <Button variant="outline" size="sm" onClick={onEdit}>
            Edit
          </Button>
          <Button
            variant="destructive"
            size="sm"
            disabled={deleteMutation.isPending}
            onClick={() => {
              if (
                !window.confirm(
                  `Delete poll "${poll.name}"? This cannot be undone.`,
                )
              )
                return;
              deleteMutation.mutate(
                { path: { id: poll.id } },
                { onSuccess: () => updatePollCache(poll) },
              );
            }}
          >
            Delete
          </Button>
        </div>
      </div>
      {showResults && results && (
        <div className="mt-4 border-t pt-4">
          <PollResultsDisplay results={results} optionMeta={optionMeta} />
        </div>
      )}
    </div>
  );
}
