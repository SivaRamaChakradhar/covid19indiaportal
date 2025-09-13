const express = require('express')
const path = require('path')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')
const {open} = require('sqlite')
const sqlite3 = require('sqlite3')
const app = express()
app.use(express.json())
const dbPath = path.join(__dirname, 'covid19IndiaPortal.db')
let db = null
const initializeDBAndSever = async () => {
  try {
    db = await open({
      filename: dbPath,
      driver: sqlite3.Database,
    })
    app.listen(3000, () => {
      console.log('server is running')
    })
  } catch (e) {
    console.log(`Error: ${e.Message}`)
    process.exit(1)
  }
}

initializeDBAndSever()

const authenticationToken = (request, response, next) => {
  let jwtToken
  const authHeader = request.headers['authorization']
  if (authHeader !== undefined) {
    jwtToken = authHeader.split(' ')[1]
  }
  if (jwtToken === undefined) {
    response.status(401)
    response.send('Invalid JWT Token')
  } else {
    jwt.verify(jwtToken, 'MY_SECRET_TOKEN', async (error, payload) => {
      if (error) {
        response.status(401)
        response.send('Invalid JWT Token')
      } else {
        request.username = payload.username
        next()
      }
    })
  }
}
// login-api
app.post('/login/', async (request, response) => {
  const {username, password} = request.body
  const selectUserQuery = `SELECT * FROM user WHERE username = '${username}';`
  const userDetails = await db.get(selectUserQuery)
  if (userDetails === undefined) {
    response.status(400)
    response.send('Invalid user')
  } else {
    const isPasswordMatched = await bcrypt.compare(
      password,
      userDetails.password,
    )
    if (!isPasswordMatched) {
      response.status(400)
      response.send('Invalid password')
    } else {
      const payload = {username: username}
      const jwtToken = jwt.sign(payload, 'MY_SECRET_TOKEN')
      response.send({jwtToken})
    }
  }
})

//getstates
app.get('/states/', authenticationToken, async (request, response) => {
  const getStatesQuery = `SELECT * FROM state;`
  const getStates = await db.all(getStatesQuery)
  response.send(
    getStates.map(eachState => {
      return {
        stateId: eachState.state_id,
        stateName: eachState.state_name,
        population: eachState.population,
      }
    }),
  )
})

//get state by id
app.get('/states/:stateId/', authenticationToken, async (request, response) => {
  const {stateId} = request.params
  const getUserQuery = `SELECT * FROM state WHERE state_id = ${stateId};`
  const getUser = await db.get(getUserQuery)
  response.send({
    stateId: getUser.state_id,
    stateName: getUser.state_name,
    population: getUser.population,
  })
})

//add district
app.post('/districts/', authenticationToken, async (request, response) => {
  const {districtName, stateId, cases, cured, active, deaths} = request.body
  const selectDistrictQuery = `SELECT * FROM district WHERE district_name = '${districtName}';`
  const districtDetails = await db.get(selectDistrictQuery)
  if (districtDetails !== undefined) {
    response.send('District already exists')
  } else {
    const insertQuery = `
      INSERT INTO
        district(district_name, state_id, cases, cured, active, deaths)
      VALUES(
        '${districtName}',
         ${stateId},
        '${cases}',
        '${cured}',
        '${active}',
        '${deaths}'
      )
    `
    await db.run(insertQuery)
    response.send('District Successfully Added')
  }
})

//get district by id
app.get(
  '/districts/:districtId/',
  authenticationToken,
  async (request, response) => {
    const {districtId} = request.params
    const getDistrictQuery = `SELECT * FROM district WHERE district_id = ${districtId};`
    const getDistrict = await db.get(getDistrictQuery)
    response.send({
      districtId: getDistrict.district_id,
      districtName: getDistrict.district_name,
      stateId: getDistrict.state_id,
      cases: getDistrict.cases,
      cured: getDistrict.cured,
      active: getDistrict.active,
      deaths: getDistrict.deaths,
    })
  },
)

app.delete(
  '/districts/:districtId/',
  authenticationToken,
  async (request, response) => {
    const {districtId} = request.params
    const selectQuery = `SELECT * FROM district WHERE district_id = ${districtId};`
    const district = await db.get(selectQuery)
    if (district === undefined) {
      response.send('There is no district with the given id')
      return
    }
    const deleteQuery = `
    DELETE FROM district WHERE district_id = ${districtId};
  `
    await db.run(deleteQuery)
    response.send('District Removed')
  },
)

app.put(
  '/districts/:districtId/',
  authenticationToken,
  async (request, response) => {
    const {districtId} = request.params
    const {districtName, stateId, cases, cured, active, deaths} = request.body
    const insertQuery = `
    UPDATE
      district
    SET
      district_name = '${districtName}',
      state_id = ${stateId},
      cases = '${cases}',
      cured = '${cured}',
      active = '${active}',
      deaths = '${deaths}'
    WHERE district_id = ${districtId};
  `
    await db.run(insertQuery)
    response.send('District Details Updated')
  },
)

app.get(
  '/states/:stateId/stats/',
  authenticationToken,
  async (request, response) => {
    const {stateId} = request.params
    const selectQuery = `
    SELECT
      SUM(cases) AS totalCases,
      SUM(cured) AS totalCured,
      SUM(active) AS totalActive,
      SUM(deaths) AS totalDeaths
    FROM
      district
    WHERE
      state_id = ${stateId}
    GROUP BY state_id;
  `
    const stats = await db.get(selectQuery)
    response.send(stats)
  },
)

module.exports = app
