import { apiClient } from './client';
import type { SupervisorNotification } from '../../entities/user/supervisorAccount';

export type Notification = SupervisorNotification;

interface InboxItem {
    id: number;
    title: string;
    body: string | null;
    created_at: string;
    is_read: boolean;
}

export async function fetchNotifications(): Promise<Notification[]> {
    const items: Notification[] = [];
    const limit = 100;
    for (let offset = 0; ; offset += limit) {
        const page = await apiClient<InboxItem[]>(`/notifications?limit=${limit}&offset=${offset}`);
        items.push(...page.map(row => ({
            id: row.id,
            title: row.title,
            message: row.body ?? '',
            details: '',
            date: row.created_at,
            is_read: row.is_read,
        })));
        if (page.length < limit) return items;
    }
}

export async function markNotificationRead(id: number): Promise<Notification[]> {
    await apiClient(`/notifications/${id}/read`, { method: 'PATCH' });
    return fetchNotifications();
}
