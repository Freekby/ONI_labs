import { CreateDateColumn, UpdateDateColumn } from 'typeorm';

/**
 * Абстрактная сущность с переиспользуемыми полями
 * даты создания и последнего изменения (глава 4).
 */
export class AbstractEntity {
  @CreateDateColumn({
    name: 'created_at',
  })
  createdAt: Date;

  @UpdateDateColumn({
    name: 'updated_at',
  })
  updatedAt: Date;
}
