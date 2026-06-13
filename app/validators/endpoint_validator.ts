import vine from '@vinejs/vine'

export const createEndpointValidator = vine.compile(
  vine.object({
    client_id: vine.string().minLength(1),
    url: vine.string().url({ require_tld: false }),
    secret: vine.string().minLength(8),
    event_types: vine.array(vine.string().minLength(1)).minLength(1),
  })
)
