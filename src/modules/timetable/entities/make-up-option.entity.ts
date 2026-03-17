import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

interface VoteRecord {
  studentId: string;
  vote: 'yes' | 'no';
}

@Entity('make_up_options')
export class MakeUpOption extends BaseEntity {
  @Column()
  cancellationId!: string;

  @Column({ length: 10 })
  date!: string;

  @Column({ length: 5 })
  startTime!: string;

  @Column({ length: 5 })
  endTime!: string;

  @Column({ nullable: true, type: 'varchar' })
  room!: string | null;

  @Column({ type: 'jsonb', default: '[]' })
  votes!: VoteRecord[];

  @Column({ default: 'proposed' })
  status!: string; // "proposed" | "confirmed" | "rejected"
}
