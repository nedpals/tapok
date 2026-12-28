import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  Badge,
  Button,
  ButtonLink,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Disclosure,
  Notice,
  SegmentedTabs,
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  StateCard,
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
  TextField,
  ToastProvider,
  useToastManager,
} from './index';

describe('Button and ButtonLink', () => {
  it('invokes onClick and respects disabled and loading states', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    const { rerender } = render(
      <Button variant="primary" onClick={onClick}>
        Save event
      </Button>,
    );

    const btn = screen.getByRole('button', { name: 'Save event' });
    await user.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button variant="primary" loading onClick={onClick}>
        Save event
      </Button>,
    );

    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
    await user.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button variant="danger" disabled onClick={onClick}>
        Remove event
      </Button>,
    );
    expect(screen.getByRole('button', { name: 'Remove event' })).toBeDisabled();
  });

  it('renders navigation links with ButtonLink', () => {
    render(
      <ButtonLink variant="secondary" size="sm" href="https://davaojs.org/events/nov">
        Open original page
      </ButtonLink>,
    );

    const link = screen.getByRole('link', { name: 'Open original page' });
    expect(link).toHaveAttribute('href', 'https://davaojs.org/events/nov');
  });
});

describe('Disclosure', () => {
  it('toggles panel visibility on trigger click', async () => {
    const user = userEvent.setup();

    render(
      <Disclosure title="Source & provenance" meta="304 Not Modified">
        <p>Document URL: https://davaojs.org/event.openajang.json</p>
      </Disclosure>,
    );

    const trigger = screen.getByRole('button', { name: /Source & provenance/i });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/Document URL:/)).not.toBeInTheDocument();

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Document URL:/)).toBeVisible();

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('supports controlled open and onOpenChange state', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();

    function ControlledDisclosure() {
      const [open, setOpen] = useState(false);
      return (
        <Disclosure
          title="Past and cancelled"
          open={open}
          onOpenChange={(next) => {
            onOpenChange(next);
            setOpen(next);
          }}
        >
          <p>Archived event entry</p>
        </Disclosure>
      );
    }

    render(<ControlledDisclosure />);

    const trigger = screen.getByRole('button', { name: /Past and cancelled/i });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(trigger);
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Archived event entry')).toBeVisible();

    await user.click(trigger);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('Sheet', () => {
  it('opens on trigger, renders title and description, and closes on Escape or close button', async () => {
    const user = userEvent.setup();

    render(
      <Sheet>
        <SheetTrigger render={<Button variant="primary">Open sheet</Button>} />
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Add link</SheetTitle>
            <SheetDescription>Paste an event or feed URL.</SheetDescription>
          </SheetHeader>
          <SheetClose render={<Button variant="secondary">Done</Button>} />
        </SheetContent>
      </Sheet>,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open sheet' }));
    expect(await screen.findByRole('dialog')).toBeVisible();
    expect(screen.getByText('Add link')).toBeVisible();
    expect(screen.getByText('Paste an event or feed URL.')).toBeVisible();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Open sheet' }));
    await screen.findByRole('dialog');
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});

describe('Dialog', () => {
  it('opens on trigger, renders title/description, and closes on Escape or close button', async () => {
    const user = userEvent.setup();

    render(
      <Dialog>
        <DialogTrigger render={<Button variant="primary">Add URL</Button>} />
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add event or feed</DialogTitle>
            <DialogDescription>
              Paste an OpenAjang event page, JSON document, or Atom feed URL.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary">Cancel</Button>} />
          </DialogFooter>
        </DialogContent>
      </Dialog>,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add URL' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeVisible();
    expect(screen.getByText('Add event or feed')).toBeVisible();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Add URL' }));
    await screen.findByRole('dialog');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});

describe('Tabs', () => {
  it('switches panels and displays optional count badges', async () => {
    const user = userEvent.setup();

    render(
      <Tabs defaultValue="events">
        <TabsList aria-label="Library sections">
          <TabsTab value="events" count={2}>
            My Events
          </TabsTab>
          <TabsTab value="feeds" count={1}>
            Feeds
          </TabsTab>
        </TabsList>
        <TabsPanel value="events">Saved events list</TabsPanel>
        <TabsPanel value="feeds">Followed feeds list</TabsPanel>
      </Tabs>,
    );

    expect(screen.getByText('Saved events list')).toBeVisible();
    expect(screen.queryByText('Followed feeds list')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Feeds/i }));
    expect(screen.getByText('Followed feeds list')).toBeVisible();
    expect(screen.queryByText('Saved events list')).not.toBeInTheDocument();
  });

  it('switches SegmentedTabs options and updates aria-selected state', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();

    function ControlledSegmented() {
      const [value, setValue] = useState<'upcoming' | 'past'>('upcoming');
      return (
        <SegmentedTabs
          aria-label="Event timeframe"
          value={value}
          onValueChange={(next) => {
            onValueChange(next);
            setValue(next);
          }}
          options={[
            { value: 'upcoming', label: 'Upcoming' },
            { value: 'past', label: 'Past (3)' },
          ]}
        />
      );
    }

    render(<ControlledSegmented />);

    expect(screen.getByRole('tablist', { name: 'Event timeframe' })).toBeVisible();
    const upcomingTab = screen.getByRole('tab', { name: 'Upcoming' });
    const pastTab = screen.getByRole('tab', { name: 'Past (3)' });

    expect(upcomingTab).toHaveAttribute('aria-selected', 'true');
    expect(pastTab).toHaveAttribute('aria-selected', 'false');

    await user.click(pastTab);
    expect(onValueChange).toHaveBeenCalledWith('past');
    expect(upcomingTab).toHaveAttribute('aria-selected', 'false');
    expect(pastTab).toHaveAttribute('aria-selected', 'true');
  });
});

describe('Notice, Badge, and TextField', () => {
  it('renders semantic notice tones with actions and appropriate roles', () => {
    const { rerender } = render(
      <Notice
        tone="danger"
        title="Cancelled"
        actions={<Button size="sm">Dismiss</Button>}
      >
        Organizer cancelled this gathering.
      </Notice>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Cancelled');
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeVisible();

    rerender(
      <Notice tone="warning" title="Listing removed">
        Removal does not mean the event was cancelled.
      </Notice>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Listing removed');
  });

  it('renders Badge and accessible TextField error state', () => {
    render(
      <div>
        <Badge tone="positive" dot>
          Source-linked
        </Badge>
        <TextField
          label="Event URL"
          defaultValue="https://example.com"
          error="No OpenAjang event found at example.com."
        />
      </div>,
    );

    expect(screen.getByText('Source-linked')).toBeVisible();
    const input = screen.getByLabelText('Event URL');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('No OpenAjang event found at example.com.')).toBeVisible();
  });

  it('adds tapok-live-dot only to positive Badge with dot', () => {
    render(
      <div>
        <Badge tone="positive" dot>
          Happening now
        </Badge>
        <Badge tone="warning" dot>
          Postponed
        </Badge>
        <Badge tone="positive">Saved</Badge>
      </div>,
    );

    const liveBadge = screen.getByText('Happening now');
    const liveDot = liveBadge.querySelector('span[aria-hidden="true"]');
    expect(liveDot).toHaveClass('tapok-live-dot');

    const warningBadge = screen.getByText('Postponed');
    const warningDot = warningBadge.querySelector('span[aria-hidden="true"]');
    expect(warningDot).not.toHaveClass('tapok-live-dot');

    const savedBadge = screen.getByText('Saved');
    expect(savedBadge.querySelector('span[aria-hidden="true"]')).toBeNull();
  });
});

describe('Toast', () => {
  it('renders actionProps Undo button and triggers callback', async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();

    function Trigger() {
      const toast = useToastManager();
      return (
        <Button
          onClick={() =>
            toast.add({
              title: 'Removed event',
              type: 'default',
              actionProps: {
                children: 'Undo',
                onClick: onUndo,
              },
            })
          }
        >
          Remove
        </Button>
      );
    }

    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText('Removed event')).toBeVisible();

    const undoButton = screen.getByRole('button', { name: 'Undo' });
    await user.click(undoButton);
    expect(onUndo).toHaveBeenCalledTimes(1);
  });
});

describe('StateCard', () => {
  it('renders icon, heading, optional description, role, and actions', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(
      <StateCard
        tone="danger"
        role="alert"
        titleAs="h2"
        icon={<span>!</span>}
        title="Could not load feed"
        description="The remote host timed out."
        action={<Button onClick={onRetry}>Retry</Button>}
        secondaryAction={<Button variant="secondary">Edit link</Button>}
      />,
    );

    expect(screen.getByRole('alert')).toBeVisible();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Could not load feed' }),
    ).toBeVisible();
    expect(screen.getByText('The remote host timed out.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Edit link' })).toBeVisible();
  });
});
