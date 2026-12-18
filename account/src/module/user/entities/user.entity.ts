import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity({
  name: 'user',
})
// Составной индекс: поиск часто идёт по логину и/или телефону (глава 4)
@Index(['login', 'phone'])
export class UserEntity {
  @PrimaryGeneratedColumn('uuid', {
    comment: 'Идентификатор пользователя',
    name: 'user_id',
  })
  readonly userId: string;

  // Индекс по логину: аутентификация ищет пользователя только по нему
  @Index()
  @Column('varchar', {
    comment: 'Логин пользователя',
    nullable: false,
    length: 20,
  })
  login: string;

  @Column('varchar', {
    comment: 'Номер телефона пользователя',
    nullable: false,
    length: 20,
  })
  phone: string;

  @Column('varchar', {
    comment: 'Имя',
    nullable: true,
  })
  firstName: string;

  @Column('varchar', {
    comment: 'Фамилия',
    nullable: true,
  })
  lastName: string;

  @Column('varchar', {
    comment: 'Отчество',
    nullable: true,
  })
  middleName: string;

  @Column('varchar', {
    comment: 'E-mail',
    nullable: true,
  })
  email: string;

  @Column('varchar', {
    comment: 'Хеш пароля',
  })
  passwordHash: string;

  @Column('varchar', {
    comment: 'Соль пароля',
  })
  passwordSalt: string;

  @Column('varchar', {
    comment: 'Баланс в копейках',
    nullable: false,
    default: '0',
  })
  balance: string;

  @Column('boolean', {
    comment: 'Был ли удален аккаунт',
    nullable: false,
    default: false,
  })
  isDeleted: boolean;
}
