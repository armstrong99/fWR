import vine from '@vinejs/vine'

export const createEventValidator = vine.compile(
  vine.object({
    event_type: vine.string().minLength(1),
    payload: vine.record(vine.any()),
    client_id: vine.string().minLength(1),
  })
)
