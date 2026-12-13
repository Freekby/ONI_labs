/**
 * Событие шины: имя топика + данные сообщения.
 */
export interface KafkaEvent<Data> {
  eventName: string;
  data: Data;
}
