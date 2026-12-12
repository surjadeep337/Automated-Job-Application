import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

// One profile per user. "data" holds the same key/value JSON the extension uses.
@Entity('profiles')
export class Profile {
  @PrimaryColumn('uuid')
  userId: string;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  data: Record<string, string>;

  @UpdateDateColumn()
  updatedAt: Date;
}
