import type { HttpContext } from '@adonisjs/core/http'
import AuthService from '#services/auth_service'
import { registerValidator, loginValidator } from '#validators/auth'
import User from '#models/user'

export default class AuthController {
  /**
   * Registrar usuario
   */
  async register({ request, response }: HttpContext) {
    try {
      const data = await request.validateUsing(registerValidator)
      const result = await AuthService.register(data)

      return response.status(201).json({
        success: true,
        message: 'Usuario registrado exitosamente',
        data: {
          user: {
            id: result.user.id,
            fullName: result.user.fullName,
            email: result.user.email
          },
          token: result.token
        }
      })
    } catch (error) {
      return response.status(400).json({
        success: false,
        message: error.message,
        data: null
      })
    }
  }

  /**
   * Iniciar sesión
   */
  async login({ request, response }: HttpContext) {
    try {
      const data = await request.validateUsing(loginValidator)
      const result = await AuthService.login(data)

      return response.status(200).json({
        success: true,
        message: 'Inicio de sesión exitoso',
        data: {
          user: {
            id: result.user.id,
            fullName: result.user.fullName,
            email: result.user.email
          },
          token: result.token
        }
      })
    } catch (error) {
      return response.status(401).json({
        success: false,
        message: error.message,
        data: null
      })
    }
  }

  /**
   * Cerrar sesión
   */
  async logout({ auth, response }: HttpContext) {
    try {
      const user = auth.user!
      await AuthService.logout(user)

      return response.status(200).json({
        success: true,
        message: 'Sesión cerrada exitosamente',
        data: null
      })
    } catch (error) {
      return response.status(400).json({
        success: false,
        message: error.message,
        data: null
      })
    }
  }

  /**
   * Obtener usuario actual
   */
  async me({ auth, response }: HttpContext) {
    try {
      const authUser = auth.user!

      // Cargar el usuario completo desde la base de datos
      const user = await User.find(authUser.id)

      if (!user) {
        throw new Error('Usuario no encontrado')
      }

      return response.status(200).json({
        success: true,
        message: 'Usuario obtenido exitosamente',
        data: {
          user: {
            id: user.id,
            fullName: user.fullName,
            email: user.email
          }
        }
      })
    } catch (error) {
      return response.status(401).json({
        success: false,
        message: 'No autenticado',
        data: null
      })
    }
  }
}