import vine from '@vinejs/vine'

export const createGameValidator = vine.compile(
  vine.object({
    // Por ahora no necesitamos parámetros adicionales para crear partida
  })
)

export const joinGameValidator = vine.compile(
  vine.object({
    gameCode: vine.string().trim().minLength(6).maxLength(6)
  })
)

export const gameActionValidator = vine.compile(
  vine.object({
    gameCode: vine.string().trim().minLength(6).maxLength(6)
  })
)

// NUEVO: Validador específico para aprobar/rechazar cartas
export const cardApprovalValidator = vine.compile(
  vine.object({
    gameCode: vine.string().trim().minLength(6).maxLength(6),
    playerId: vine.number() // Ya no es opcional
  })
)