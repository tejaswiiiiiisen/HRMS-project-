const swaggerJsdoc = require('swagger-jsdoc')

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'HRMS API Documentation',
      version: '1.0.0',
      description: 'Comprehensive API documentation for Human Resource Management System',
      contact: {
        name: 'API Support',
        email: 'support@hrms.com'
      }
    },
    servers: [
      {
        url: 'http://localhost:4000/api',
        description: 'Development server'
      },
      {
        url: 'https://api.hrms.com/api',
        description: 'Production server'
      }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Enter JWT token obtained from login endpoint'
        }
      },
      schemas: {
        User: {
          type: 'object',
          properties: {
            _id: {
              type: 'string',
              description: 'User ID'
            },
            name: {
              type: 'string',
              description: 'User full name'
            },
            email: {
              type: 'string',
              format: 'email',
              description: 'User email address'
            },
            role: {
              type: 'string',
              enum: ['Employee', 'Manager', 'HR', 'Admin'],
              description: 'User role'
            },
            team: {
              type: 'string',
              description: 'Team name'
            },
            isActive: {
              type: 'boolean',
              description: 'Whether the user account is active'
            },
            joinedAt: {
              type: 'string',
              format: 'date-time',
              description: 'Date when user joined'
            },
            profile: {
              type: 'object',
              properties: {
                phone: {
                  type: 'string'
                },
                address: {
                  type: 'string'
                }
              }
            },
            createdAt: {
              type: 'string',
              format: 'date-time'
            },
            updatedAt: {
              type: 'string',
              format: 'date-time'
            }
          }
        },
        Leave: {
          type: 'object',
          properties: {
            _id: {
              type: 'string',
              description: 'Leave request ID'
            },
            userId: {
              oneOf: [
                { type: 'string' },
                { $ref: '#/components/schemas/User' }
              ],
              description: 'User who requested the leave'
            },
            leaveType: {
              type: 'string',
              enum: ['Sick', 'Vacation', 'Personal', 'Emergency', 'Other'],
              description: 'Type of leave'
            },
            startDate: {
              type: 'string',
              format: 'date',
              description: 'Leave start date'
            },
            endDate: {
              type: 'string',
              format: 'date',
              description: 'Leave end date'
            },
            numberOfDays: {
              type: 'number',
              description: 'Number of leave days'
            },
            reason: {
              type: 'string',
              description: 'Reason for leave'
            },
            status: {
              type: 'string',
              enum: ['Pending', 'Approved', 'Rejected', 'Cancelled'],
              description: 'Leave request status'
            },
            reviewedBy: {
              oneOf: [
                { type: 'string' },
                { $ref: '#/components/schemas/User' }
              ],
              description: 'User who reviewed the leave request'
            },
            reviewedAt: {
              type: 'string',
              format: 'date-time',
              description: 'Date when leave was reviewed'
            },
            rejectionReason: {
              type: 'string',
              description: 'Reason for rejection (if rejected)'
            },
            requestedAt: {
              type: 'string',
              format: 'date-time',
              description: 'Date when leave was requested'
            },
            createdAt: {
              type: 'string',
              format: 'date-time'
            },
            updatedAt: {
              type: 'string',
              format: 'date-time'
            }
          }
        },
        Error: {
          type: 'object',
          properties: {
            message: {
              type: 'string',
              description: 'Error message'
            }
          }
        },
        LoginRequest: {
          type: 'object',
          required: ['email', 'password'],
          properties: {
            email: {
              type: 'string',
              format: 'email'
            },
            password: {
              type: 'string',
              format: 'password'
            }
          }
        },
        RegisterRequest: {
          type: 'object',
          required: ['name', 'email', 'password'],
          properties: {
            name: {
              type: 'string'
            },
            email: {
              type: 'string',
              format: 'email'
            },
            password: {
              type: 'string',
              format: 'password'
            },
            role: {
              type: 'string',
              enum: ['Employee', 'Manager', 'HR', 'Admin'],
              default: 'Employee'
            },
            team: {
              type: 'string'
            },
            profile: {
              type: 'object',
              properties: {
                phone: {
                  type: 'string'
                },
                address: {
                  type: 'string'
                }
              }
            }
          }
        },
        LeaveRequest: {
          type: 'object',
          required: ['leaveType', 'startDate', 'endDate', 'reason'],
          properties: {
            leaveType: {
              type: 'string',
              enum: ['Sick', 'Vacation', 'Personal', 'Emergency', 'Other']
            },
            startDate: {
              type: 'string',
              format: 'date'
            },
            endDate: {
              type: 'string',
              format: 'date'
            },
            reason: {
              type: 'string'
            }
          }
        },
        AuthResponse: {
          type: 'object',
          properties: {
            message: {
              type: 'string'
            },
            user: {
              $ref: '#/components/schemas/User'
            },
            accessToken: {
              type: 'string'
            },
            refreshToken: {
              type: 'string'
            }
          }
        }
      }
    },
    tags: [
      {
        name: 'Authentication',
        description: 'User authentication and authorization endpoints'
      },
      {
        name: 'Employee',
        description: 'Employee management endpoints'
      },
      {
        name: 'Leave',
        description: 'Employee leave request endpoints'
      },
      {
        name: 'HR',
        description: 'HR management endpoints (HR and Admin only)'
      },
      {
        name: 'HR Leave',
        description: 'HR leave management endpoints (HR and Admin only)'
      },
      {
        name: 'Admin',
        description: 'Admin management endpoints (Admin only)'
      },
      {
        name: 'Admin Leave',
        description: 'Admin leave management endpoints (Admin only)'
      }
    ]
  },
  apis: ['./controllers/*.js', './routes/*.js'] // Path to the API files
}

const swaggerSpec = swaggerJsdoc(options)

module.exports = swaggerSpec
