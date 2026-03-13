import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CheckoutForm } from './CheckoutForm';

describe('CheckoutForm', () => {
  it('defaults to delivery mode and requires address', () => {
    render(<CheckoutForm onSubmit={vi.fn()} submitting={false} />);

    expect(screen.getByLabelText(/delivery address/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/table number/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/dine-in code/i)).not.toBeInTheDocument();
  });

  it('submits delivery payload with address', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<CheckoutForm onSubmit={onSubmit} submitting={false} />);

    await user.type(screen.getByLabelText(/delivery address/i), '789 Pine St');
    await user.click(screen.getByRole('button', { name: /place order/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      fulfillment_type: 'delivery',
      delivery_address: '789 Pine St',
      notes: undefined,
    });
  });

  it('switches to dine-in and shows presence code + table inputs', async () => {
    const user = userEvent.setup();
    render(<CheckoutForm onSubmit={vi.fn()} submitting={false} />);

    await user.click(screen.getByText(/i.?m here/i));

    expect(screen.queryByLabelText(/delivery address/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/dine-in code/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/e\.g\. 12/i)).toBeInTheDocument();
  });

  it('requires presence code for dine-in (HTML5 validation blocks submit)', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<CheckoutForm onSubmit={onSubmit} submitting={false} />);

    await user.click(screen.getByText(/i.?m here/i));
    await user.type(screen.getByPlaceholderText(/e\.g\. 12/i), '42');
    // leave presence code empty
    await user.click(screen.getByRole('button', { name: /place order/i }));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits dine-in with table number and presence code', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<CheckoutForm onSubmit={onSubmit} submitting={false} />);

    await user.click(screen.getByText(/i.?m here/i));
    await user.type(screen.getByLabelText(/dine-in code/i), 'ABCD-1234');
    await user.type(screen.getByPlaceholderText(/e\.g\. 12/i), '42');
    await user.click(screen.getByRole('button', { name: /place order/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      fulfillment_type: 'dine_in',
      presence_code: 'ABCD-1234',
      table_number: '42',
      notes: undefined,
    });
  });

  it('submits dine-in with check-in code flag and presence code', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<CheckoutForm onSubmit={onSubmit} submitting={false} />);

    await user.click(screen.getByText(/i.?m here/i));
    await user.type(screen.getByLabelText(/dine-in code/i), 'WXYZ-5678');
    await user.click(screen.getByText(/check-in code/i));

    expect(screen.getByText(/we.?ll generate a short code/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /place order/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      fulfillment_type: 'dine_in',
      presence_code: 'WXYZ-5678',
      use_check_in_code: true,
      notes: undefined,
    });
  });

  it('includes notes when provided', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<CheckoutForm onSubmit={onSubmit} submitting={false} />);

    await user.type(screen.getByLabelText(/delivery address/i), 'addr');
    await user.type(screen.getByLabelText(/notes/i), 'Extra spicy');
    await user.click(screen.getByRole('button', { name: /place order/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      fulfillment_type: 'delivery',
      delivery_address: 'addr',
      notes: 'Extra spicy',
    });
  });

  it('disables submit when submitting', () => {
    render(<CheckoutForm onSubmit={vi.fn()} submitting={true} />);
    expect(screen.getByRole('button', { name: /placing order/i })).toBeDisabled();
  });
});
