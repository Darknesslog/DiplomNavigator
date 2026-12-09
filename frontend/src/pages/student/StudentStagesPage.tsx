import type { StudentData } from '../../entities/student/student';
import { AssignmentStages } from '../../shared/AssignmentStages';
import { Heading } from './StudentComponents';

export function StudentStagesPage({ data, navigate }: {
    data: StudentData;
    navigate: (p: string) => void;
}) {
    return <>
        <button className="st-link" onClick={() => navigate('my-work')}>Назад к моей работе</button>
        <Heading title="Этапы ВКР" />
        {data.work ? <AssignmentStages key={data.work.id} assignmentId={data.work.id}
            supervisor={false} active={data.work.status === 'active'} />
            : <p>Работа пока не закреплена</p>}
    </>;
}
