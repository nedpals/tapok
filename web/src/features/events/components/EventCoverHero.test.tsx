import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { OpenAjangEvent } from '@openajang/core';
import { EventCoverHero } from './EventCoverHero';

afterEach(() => {
  cleanup();
});

function makeEvent(overrides: Partial<OpenAjangEvent> = {}): OpenAjangEvent {
  return {
    openajang: '0.1',
    type: 'event',
    id: 'urn:uuid:33333333-3333-4333-8333-333333333333',
    url: 'https://davaojs.org/events/meetup/',
    title: 'DavaoJS Meetup',
    status: 'scheduled',
    starts_at: '2026-11-14T18:00:00+08:00',
    ends_at: '2026-11-14T21:00:00+08:00',
    time_zone: 'Asia/Manila',
    updated_at: '2026-11-01T08:00:00+08:00',
    organizer: { name: 'DavaoJS' },
    location: {
      type: 'physical',
      physical: { status: 'confirmed', name: 'Coffee Spot' },
    },
    ...overrides,
  };
}

function setNaturalDimensions(
  img: HTMLImageElement,
  naturalWidth: number,
  naturalHeight: number,
) {
  Object.defineProperty(img, 'naturalWidth', {
    configurable: true,
    value: naturalWidth,
  });
  Object.defineProperty(img, 'naturalHeight', {
    configurable: true,
    value: naturalHeight,
  });
}

describe('EventCoverHero', () => {
  it('renders square framing with object-cover when dimensions are missing or near-square', () => {
    const event = makeEvent({
      image: {
        url: 'https://cdn.example.org/square-poster.jpg',
        alt: 'Square meetup poster',
        width: 1080,
        height: 1080,
      },
    });

    render(<EventCoverHero event={event} size="page" />);

    const img = screen.getByRole('img', { name: 'Square meetup poster' });
    const figure = img.closest('figure');
    expect(figure).toHaveAttribute('data-cover-layout', 'square');
    expect(figure).toHaveClass('aspect-square');
    expect(img).toHaveClass('object-cover');
    expect(figure?.querySelectorAll('img')).toHaveLength(1);
  });

  it('renders landscape framing with blurred backdrop and object-contain from metadata dimensions', () => {
    const event = makeEvent({
      image: {
        url: 'https://cdn.example.org/meetup-banner.jpg',
        alt: 'Meetup landscape banner',
        width: 1200,
        height: 630,
      },
    });

    const { rerender } = render(<EventCoverHero event={event} size="page" />);

    const img = screen.getByRole('img', { name: 'Meetup landscape banner' });
    const figure = img.closest('figure')!;
    expect(figure).toHaveAttribute('data-cover-layout', 'landscape');
    expect(figure).toHaveClass('max-w-full', 'md:max-w-[260px]');
    expect(img).toHaveClass('object-contain');

    // Decorative blurred backdrop is hidden from assistive tech so only 1 accessible img exists.
    const allImgs = figure.querySelectorAll('img');
    expect(allImgs).toHaveLength(2);
    expect(allImgs[0]).toHaveAttribute('aria-hidden', 'true');
    expect(allImgs[0]).toHaveAttribute('alt', '');
    expect(screen.getAllByRole('img')).toHaveLength(1);

    // Sheet size allows generous landscape width up to 360px.
    rerender(<EventCoverHero event={event} size="sheet" />);
    expect(
      screen.getByRole('img', { name: 'Meetup landscape banner' }).closest('figure'),
    ).toHaveClass('max-w-[360px]');
  });

  it('adapts to landscape on image load when metadata dimensions are absent and resets when URL changes', () => {
    const firstEvent = makeEvent({
      image: {
        url: 'https://cdn.example.org/gdg-banner.jpg',
        alt: 'GDG banner',
      },
    });

    const { rerender } = render(<EventCoverHero event={firstEvent} size="page" />);

    const initialImg = screen.getByRole('img', {
      name: 'GDG banner',
    }) as HTMLImageElement;
    expect(initialImg.closest('figure')).toHaveAttribute(
      'data-cover-layout',
      'square',
    );

    setNaturalDimensions(initialImg, 1600, 900);
    fireEvent.load(initialImg);

    const landscapeImg = screen.getByRole('img', { name: 'GDG banner' });
    expect(landscapeImg.closest('figure')).toHaveAttribute(
      'data-cover-layout',
      'landscape',
    );
    expect(landscapeImg).toHaveClass('object-contain');

    // Switching to a new cover URL without dimensions resets back to square until loaded.
    const secondEvent = makeEvent({
      image: {
        url: 'https://cdn.example.org/next-event.jpg',
        alt: 'Next event poster',
      },
    });
    rerender(<EventCoverHero event={secondEvent} size="page" />);

    const nextImg = screen.getByRole('img', { name: 'Next event poster' });
    expect(nextImg.closest('figure')).toHaveAttribute(
      'data-cover-layout',
      'square',
    );
  });

  it('renders portrait framing with aspect-[4/5], blurred backdrop, and object-contain', () => {
    const event = makeEvent({
      image: {
        url: 'https://cdn.example.org/tall-flyer.jpg',
        alt: 'Tall vertical flyer',
        width: 720,
        height: 1280,
      },
    });

    render(<EventCoverHero event={event} size="page" />);

    const img = screen.getByRole('img', { name: 'Tall vertical flyer' });
    const figure = img.closest('figure')!;
    expect(figure).toHaveAttribute('data-cover-layout', 'portrait');
    expect(figure).toHaveClass('aspect-[4/5]');
    expect(img).toHaveClass('object-contain');
    expect(figure.querySelectorAll('img')).toHaveLength(2);
    expect(figure.querySelectorAll('img')[0]).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });

  it('falls back to the geometric placeholder when the cover image fails to load', () => {
    const event = makeEvent({
      image: {
        url: 'https://cdn.example.org/broken.jpg',
        alt: 'Broken banner',
        width: 1200,
        height: 630,
      },
    });

    render(<EventCoverHero event={event} size="page" />);

    const img = screen.getByRole('img', { name: 'Broken banner' });
    fireEvent.error(img);

    const placeholder = screen.getByLabelText('Event cover placeholder');
    expect(placeholder).toHaveAttribute('data-cover-layout', 'placeholder');
    expect(within(placeholder).getByText('In person')).toBeInTheDocument();
  });

  it('renders the geometric placeholder with attendance mode and series when no image is set', () => {
    const event = makeEvent({
      image: undefined,
      location: {
        type: 'virtual',
        virtual: { status: 'confirmed', platform: 'Zoom' },
      },
      series: { id: 'davao-monthly', title: 'Davao Monthly' },
    });

    render(<EventCoverHero event={event} size="sheet" />);

    const placeholder = screen.getByLabelText('Event cover placeholder');
    expect(placeholder).toHaveAttribute('data-cover-layout', 'placeholder');
    expect(within(placeholder).getByText('Online')).toBeInTheDocument();
    expect(within(placeholder).getByText('Davao Monthly')).toBeInTheDocument();
  });
});
