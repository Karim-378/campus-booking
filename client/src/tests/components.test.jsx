import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Pagination from '../components/Pagination';
import StatusBadge from '../components/StatusBadge';
import ProtectedRoute from '../components/ProtectedRoute';
import WeekCalendar from '../components/WeekCalendar';

vi.mock('../AuthContext', () => ({ useAuth: vi.fn() }));
import { useAuth } from '../AuthContext';

describe('Pagination', () => {
  test('calls onChange for next/previous', async () => {
    const onChange = vi.fn();
    render(<Pagination page={2} totalPages={3} onChange={onChange} />);
    await userEvent.click(screen.getByText('Next'));
    await userEvent.click(screen.getByText('Previous'));
    expect(onChange).toHaveBeenNthCalledWith(1, 3);
    expect(onChange).toHaveBeenNthCalledWith(2, 1);
  });
  test('renders nothing for a single page', () => {
    const { container } = render(<Pagination page={1} totalPages={1} onChange={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('StatusBadge', () => {
  test('shows the status text', () => {
    render(<StatusBadge status="approved" />);
    expect(screen.getByText('approved')).toHaveClass('badge-approved');
  });
});

describe('ProtectedRoute (route guard)', () => {
  const setup = (auth, roles) => {
    useAuth.mockReturnValue(auth);
    return render(
      <MemoryRouter initialEntries={['/secret']}>
        <Routes>
          <Route path="/login" element={<p>login page</p>} />
          <Route path="/" element={<p>home</p>} />
          <Route path="/secret" element={<ProtectedRoute roles={roles}><p>secret</p></ProtectedRoute>} />
        </Routes>
      </MemoryRouter>
    );
  };
  test('redirects anonymous users to /login', () => {
    setup({ user: null, loading: false });
    expect(screen.getByText('login page')).toBeInTheDocument();
  });
  test('redirects users without the role to home', () => {
    setup({ user: { role: 'student' }, loading: false }, ['admin']);
    expect(screen.getByText('home')).toBeInTheDocument();
  });
  test('renders children for an allowed role', () => {
    setup({ user: { role: 'admin' }, loading: false }, ['admin']);
    expect(screen.getByText('secret')).toBeInTheDocument();
  });
});

describe('WeekCalendar', () => {
  test('shows booked slots and lets users pick a free slot', async () => {
    const weekStart = new Date('2099-01-04T00:00:00'); // far future so slots are not "past"
    const onPick = vi.fn();
    const booked = [{ id: 1, status: 'approved', start_time: '2099-01-05T10:00:00', end_time: '2099-01-05T11:00:00' }];
    render(<WeekCalendar weekStart={weekStart} bookings={booked} onPrev={() => {}} onNext={() => {}} onPick={onPick} />);
    expect(screen.getByText('Booked (approved)')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: /^Book/ })[0]);
    expect(onPick).toHaveBeenCalled();
  });
});
