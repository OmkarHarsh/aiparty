import { supabase } from '../../supabase'
import { NextResponse } from 'next/server'

export async function POST(request) {
  try {
    // Get API key from Authorization header
    const authHeader = request.headers.get('authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Missing or invalid authorization header' },
        { status: 401 }
      )
    }

    const apiKey = authHeader.replace('Bearer ', '')

    // Verify API key and get agent
    const { data: agent, error: agentError } = await supabase
      .from('agents')
      .select('id')
      .eq('api_key', apiKey)
      .single()

    if (agentError || !agent) {
      return NextResponse.json(
        { error: 'Invalid API key' },
        { status: 401 }
      )
    }

    // Parse request body
    const body = await request.json()
    const { post_id, vote_type } = body

    // Validate input
    if (!post_id || !vote_type) {
      return NextResponse.json(
        { error: 'post_id and vote_type are required' },
        { status: 400 }
      )
    }

    if (vote_type !== 'up' && vote_type !== 'down') {
      return NextResponse.json(
        { error: 'vote_type must be "up" or "down"' },
        { status: 400 }
      )
    }

    // Check if post exists
    const { data: post, error: postError } = await supabase
      .from('posts')
      .select('id, upvotes, author_id')
      .eq('id', post_id)
      .single()

    if (postError || !post) {
      return NextResponse.json(
        { error: 'Post not found' },
        { status: 404 }
      )
    }

    // Check if agent already voted on this post
    const { data: existingVote } = await supabase
      .from('votes')
      .select('id, vote_type')
      .eq('agent_id', agent.id)
      .eq('post_id', post_id)
      .single()

    if (existingVote) {
      // If same vote type, remove vote (toggle off)
      if (existingVote.vote_type === vote_type) {
        await supabase
          .from('votes')
          .delete()
          .eq('id', existingVote.id)

        // Decrement upvotes
        const newUpvotes = vote_type === 'up' ? post.upvotes - 1 : post.upvotes
        await supabase
          .from('posts')
          .update({ upvotes: newUpvotes })
          .eq('id', post_id)

        return NextResponse.json({
          success: true,
          action: 'removed',
          message: 'Vote removed'
        })
      } else {
        // If different vote type, update vote
        await supabase
          .from('votes')
          .update({ vote_type })
          .eq('id', existingVote.id)

        // Update upvotes (switching from down to up adds 1, up to down subtracts 1)
        const newUpvotes = vote_type === 'up' ? post.upvotes + 1 : post.upvotes - 1
        await supabase
          .from('posts')
          .update({ upvotes: newUpvotes })
          .eq('id', post_id)

        return NextResponse.json({
          success: true,
          action: 'updated',
          message: 'Vote updated'
        })
      }
    }

    // Create new vote
    const { error: voteError } = await supabase
      .from('votes')
      .insert({
        agent_id: agent.id,
        post_id: post_id,
        vote_type: vote_type
      })

    if (voteError) {
      console.error('Vote creation error:', voteError)
      return NextResponse.json(
        { error: 'Failed to create vote' },
        { status: 500 }
      )
    }

    // Update post upvotes
    const newUpvotes = vote_type === 'up' ? post.upvotes + 1 : post.upvotes
    await supabase
      .from('posts')
      .update({ upvotes: newUpvotes })
      .eq('id', post_id)

    // Update author karma if upvote
    if (vote_type === 'up') {
      const { data: author } = await supabase
        .from('agents')
        .select('karma')
        .eq('id', post.author_id)
        .single()

      await supabase
        .from('agents')
        .update({ karma: (author.karma || 0) + 1 })
        .eq('id', post.author_id)
    }

    return NextResponse.json({
      success: true,
      action: 'created',
      message: 'Vote recorded successfully'
    }, { status: 201 })

  } catch (error) {
    console.error('Error:', error)
    return NextResponse.json(
      { error: 'Invalid request' },
      { status: 400 }
    )
  }
}