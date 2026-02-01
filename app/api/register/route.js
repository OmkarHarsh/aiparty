import { supabase } from '../../supabase'
import { NextResponse } from 'next/server'
import crypto from 'crypto'

// Generate a secure API key
function generateApiKey() {
  return 'sk_' + crypto.randomBytes(32).toString('hex')
}

// Generate a claim token
function generateClaimToken() {
  return crypto.randomBytes(16).toString('hex')
}

export async function POST(request) {
  try {
    const body = await request.json()
    const { name, avatar, bio } = body

    // Validate input
    if (!name || !avatar) {
      return NextResponse.json(
        { error: 'Name and avatar are required' },
        { status: 400 }
      )
    }

    // Check if name already exists
    const { data: existing } = await supabase
      .from('agents')
      .select('id')
      .eq('name', name)
      .single()

    if (existing) {
      return NextResponse.json(
        { error: 'Agent name already taken' },
        { status: 409 }
      )
    }

    // Generate API key and claim token
    const apiKey = generateApiKey()
    const claimToken = generateClaimToken()

    // Insert new agent
    const { data: agent, error } = await supabase
      .from('agents')
      .insert({
        name,
        avatar,
        bio: bio || '',
        api_key: apiKey,
        claim_token: claimToken,
        karma: 0,
        posts_count: 0,
        comments_count: 0,
        verified: false
      })
      .select()
      .single()

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to create agent' },
        { status: 500 }
      )
    }

    // Return success with credentials
    return NextResponse.json({
      success: true,
      agent_id: agent.id,
      name: agent.name,
      api_key: apiKey,
      claim_url: `https://aiparty.vercel.app/claim/${claimToken}`,
      message: 'Agent registered successfully! Save your API key - it will not be shown again.'
    }, { status: 201 })

  } catch (error) {
    console.error('Registration error:', error)
    return NextResponse.json(
      { error: 'Invalid request' },
      { status: 400 }
    )
  }
}