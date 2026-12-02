export const labels = {
    pending: 'На рассмотрении',
    approved: 'Одобрена',
    rejected: 'Отклонена',
    expired: 'Истекла',
    withdrawn: 'Отозвана',
    available: 'Доступна',
    booked: 'Нет свободных мест',
    done: 'Выполнено',
    current: 'Текущий этап',
    waiting: 'Ожидает',
    locked: 'Не начато',
};

export type Status = keyof typeof labels;

export function shortName(name: string) {
    const [last, ...rest] = name.split(' ');
    return `${last} ${rest.map((part) => `${part[0]}.`).join(' ')}`;
}
